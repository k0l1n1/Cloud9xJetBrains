"""Recompute team metrics from Parquet with independent SQL and compare the running API."""

import sys
from pathlib import Path
from typing import Any

import duckdb
import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.config import STATE  # noqa: E402

SQL = """
with team as (
    select rid, bool_or(list_contains(items,$weapon)) as held, count(items)=5 as covered,
        list(pid) as players, min(side) as side
    from roster where team=$team group by rid
), kills as (
    select *,row_number() over(partition by rid order by stamp,seq,ordinal) idx
    from events where kind='player-killed-player'
), firsts as (
    select rid, actor from kills where idx=1
), utility as (
    select rid, count(*) casts, count(x) mapped from events
    where kind='player-used-ability' and team=$team group by rid
), deaths as (
    select a.rid,a.idx, count(b.idx)>0 as traded from kills a
    join team t on t.rid=a.rid
    left join kills b on b.rid=a.rid and b.idx>a.idx and b.stamp-a.stamp<=5000
        and b.target=a.actor and b.actor!=a.target and list_contains(t.players,b.actor)
    where list_contains(t.players,a.target) group by a.rid,a.idx
), results as (
    select rid,count(*) deaths,countif(traded) trades from deaths group by rid
)
select rid,winner=$team as won,if(covered,held,null) as owned,
    if(actor is null,null,list_contains(players,actor)) as opened,side,
    coalesce(casts,0),coalesce(mapped,0),coalesce(trades,0),coalesce(deaths,0)
from rounds join team using(rid) left join firsts using(rid)
left join utility using(rid) left join results using(rid)
"""


def verify(
    db: duckdb.DuckDBPyConnection, client: httpx.Client, team: str, weapon: str
) -> None:
    expected = db.execute(SQL, {"team": team, "weapon": weapon}).fetchall()
    data = (
        client.get("dashboard/overview", params={"team": team, "weapon": weapon})
        .raise_for_status()
        .json()
    )
    actual = {r["rid"]: r for r in data["rounds"]}
    assert len(actual) == len(expected) == len(data["rounds"])
    for rid, won, held, opening, side, casts, _, _, _ in expected:
        r = actual[rid]
        assert (
            r["win"],
            None if r["owners"] is None else bool(r["owners"]),
            r["opening"],
            r["side"],
            r["casts"],
        ) == (won, held, opening, side, casts)
    assert (data["matched"], data["cast_count"]) == (
        sum(e[6] for e in expected),
        sum(e[5] for e in expected),
    )
    metrics = data["metrics"]

    def compare(i: int, pool: list[tuple[str, Any]]) -> None:
        m = metrics[i]
        hits = {k for k, v in pool if v}
        assert m["total"] == sum(v is not None for _, v in pool)
        assert m["hits"] == len(hits) == len(m["refs"]) and set(m["refs"]) == hits

    compare(1, [(r[0], r[1]) for r in expected])
    compare(2, [(r[0], r[3]) for r in expected])
    compare(3, [(r[0], r[2]) for r in expected])
    for i, side in enumerate(("attacker", "defender"), 4):
        compare(i, [(r[0], r[1]) for r in expected if r[4] == side])
    compare(6, [(r[0], r[5] > 0) for r in expected])
    for i, held in enumerate((True, False), 7):
        compare(i, [(r[0], r[1]) for r in expected if r[2] is held])
    assert metrics[9]["hits"] == sum(r[7] for r in expected)
    assert metrics[9]["total"] == sum(r[8] for r in expected)
    assert set(metrics[9]["refs"]) == {r[0] for r in expected if r[7]}
    for p in data["patterns"]:
        assert p["hits"] == len(set(p["refs"])) <= p["total"]
        assert set(p["refs"]) <= actual.keys()
    print(weapon, len(expected), "rounds verified", flush=True)


def main() -> None:
    with (
        duckdb.connect(config={"threads": 2}) as db,
        httpx.Client(
            base_url="http://127.0.0.1:8127/api/v1/", timeout=90, trust_env=False
        ) as client,
    ):
        catalog = client.get("catalog").raise_for_status().json()["games"]
        ids = {g["sid"] for g in catalog}
        teams = {n: i for g in catalog for i, n in g["teams"].items()}
        if not ids:
            raise SystemExit("No imported series")
        for table in ("roster", "events", "rounds"):
            db.read_parquet(
                [str(STATE / sid / (table + ".parquet")) for sid in ids]
            ).create_view(table)
        for name in ("Cloud9", "Sentinels"):
            for weapon in ("operator", "odin"):
                verify(db, client, teams[name], weapon)
        f = {
            "team": teams["Sentinels"],
            "map": "lotus",
            "agent": "vyse",
            "ability": "shear",
            "side": "defender",
        }
        a = client.get("dashboard/overview", params=f).raise_for_status().json()
        assert a["rounds"]
        result = (
            client.post(
                "assistant/query",
                json={"filters": f, "question": "Where do they cast Shear?"},
            )
            .raise_for_status()
            .json()
        )
        cluster = next(p for p in a["patterns"] if p["skill"] == "shear")
        assert f"{cluster['hits']}/{cluster['total']}" in result["text"]
        assert result["refs"] == cluster["refs"][:12]
        for rid in result["refs"]:
            events = client.get("evidence/" + rid).raise_for_status().json()["events"]
            assert any(
                e["eid"] in cluster["event_ids"]
                and e["target"] == "shear"
                and e["actor"] == cluster["player"]
                for e in events
            )
        print(
            "Verified assistant evidence",
            len(result["refs"]),
            "rounds",
            cluster["hits"],
            cluster["total"],
            a["cast_count"],
            a["metrics"][6]["hits"],
        )


if __name__ == "__main__":
    main()
