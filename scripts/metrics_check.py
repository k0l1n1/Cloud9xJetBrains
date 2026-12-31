"""Recompute team metrics from Parquet with independent SQL and compare the running API."""

import json
import math
import sys
import tempfile
from collections import Counter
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
    bands = db.execute(
        """select rid,if(count(value)=5,sum(value),null),
    list(pid) filter(where list_contains(items,$weapon)),count(items)=5 from roster where team=$team group by rid""",
        {"team": team, "weapon": weapon},
    ).fetchall()
    for rid, cost, held, covered in bands:
        assert actual[rid]["economy"] == cost
        if covered:
            assert sorted(actual[rid]["owners"]) == sorted(held or [])
    continuity = db.execute(
        """with team as (select gid,n,rid,list(pid) filter(where list_contains(items,$weapon)) as owners from roster join rounds using(rid) where team=$team group by all having count(items)=5)
    select b.rid, list_has_any(a.owners,coalesce(b.owners,[])) from team a join team b on a.gid=b.gid and a.n+1=b.n where a.owners is not null""",
        {"team": team, "weapon": weapon},
    ).fetchall()
    c = data["weapon_metrics"][4]
    assert c["total"] == len(continuity) and set(c["refs"]) == {
        rid for rid, outcome in continuity if outcome
    }
    counts = db.execute(
        """select case when sec<0 then 'buy' when sec<20 then 'early' when sec<60 then 'mid' else 'late' end as phase,count(*) from events where team=? and kind='player-used-ability' group by all""",
        [team],
    ).fetchall()
    assert data["timings"] == dict(counts)
    weapons = db.execute(
        """select coalesce(weapon,'unknown'),count(*) from events where team=? and kind='player-killed-player' group by all""",
        [team],
    ).fetchall()
    assert data["weapons"] == dict(weapons)
    picks = db.execute(
        "select agent,count(distinct gid) from roster join rounds using(rid) where team=? group by agent",
        [team],
    ).fetchall()
    assert {p["label"]: p["hits"] for p in data["agent_metrics"]} == {
        agent.title(): count for agent, count in picks
    }
    records = db.execute(
        "select sid,gid,countif(winner=?)>count(*)/2 from rounds join (select distinct rid from roster where team=?) using(rid) group by all",
        [team, team],
    ).fetchall()
    assert (metrics[0]["hits"], metrics[0]["total"]) == (
        sum(w for _, _, w in records),
        len(records),
    )
    series: Counter[str] = Counter()
    for sid, _, won in records:
        series[sid] += 1 if won else -1
    complete = []
    for sid, margin in series.items():
        audit = json.loads((STATE / sid / "audit.json").read_bytes())
        if (
            margin
            and not audit["excluded"]
            and audit["types"].get("team-won-series") == 1
            and not audit["types"].get("team-!won-series")
            and len(audit["games"]) == audit["types"].get("series-ended-game")
        ):
            complete.append(margin > 0)
    assert data["series_metric"]["hits"] == sum(complete) and data["series_metric"][
        "total"
    ] == len(complete)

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


def selections(db: duckdb.DuckDBPyConnection, client: httpx.Client, team: str) -> None:
    players = db.execute(
        "select pid,count(*) n from roster where team=? group by pid order by n desc,pid limit 2",
        [team],
    ).fetchall()
    for pid, n in players:
        selection = (
            client.get("dashboard/overview", params={"team": team, "player": pid})
            .raise_for_status()
            .json()
        )
        assert len(selection["rounds"]) == n
        observed = {r["rid"]: (r["casts"], r["kills"]) for r in selection["rounds"]}
        actual = db.execute(
            """select p.rid,count(*) filter(where e.kind='player-used-ability'),count(*) filter(where e.kind='player-killed-player' and weapon='operator')
         from roster p left join events e on p.pid=e.actor and p.rid=e.rid where p.pid=? and p.team=? group by all""",
            [pid, team],
        ).fetchall()
        # Per-round kills are weapon-specific. The distribution spans all weapons.
        assert observed == {rid: (a, b) for rid, a, b in actual}
        all_kills = db.execute(
            """select coalesce(weapon,'unknown'),count(*) from events
            where team=? and actor=? and kind='player-killed-player' group by all""",
            [team, pid],
        ).fetchall()
        assert selection["weapons"] == dict(all_kills)
        assert sum(r["kills"] for r in selection["rounds"]) == dict(all_kills).get(
            "operator", 0
        )
    opponent, rounds = db.execute(
        """select a.team,count(distinct a.rid) as n from roster a join roster b using(rid) where b.team=? and a.team<>b.team group by a.team order by n desc,a.team limit 1""",
        [team],
    ).fetchall()[0]
    data = (
        client.get("dashboard/overview", params={"team": team, "opponent": opponent})
        .raise_for_status()
        .json()
    )
    assert len(data["rounds"]) == rounds
    by_map = db.execute(
        """select gid,count(distinct r.rid),countif(e.kind='player-used-ability' and e.team=?) from rounds r left join events e using(rid) where r.rid in (select rid from roster where team=?) group by gid order by min(start) desc""",
        [team, team],
    ).fetchall()
    if len(by_map) > 1:
        trend = (
            client.post(
                "assistant/query",
                json={"filters": {"team": team}, "question": "Recent trend?"},
            )
            .raise_for_status()
            .json()
        )
        for part in (by_map[:1], by_map[1:]):
            count = sum(r[1] for r in part)
            rate = sum(r[2] for r in part) / count
            assert (
                f"{rate:.2f}" in trend["text"] and f"({count} rounds)" in trend["text"]
            )
        assert trend["refs"] and all(
            r.startswith(by_map[0][0] + ".") for r in trend["refs"]
        )
    print(
        "Verified players, opponent and dates",
        len(players),
        rounds,
        len(by_map),
        flush=True,
    )


def main() -> None:
    with (
        duckdb.connect(
            config={
                "threads": 2,
                "memory_limit": "256MB",
                "temp_directory": tempfile.gettempdir(),
            }
        ) as db,
        httpx.Client(
            base_url="http://127.0.0.1:8127/api/v1/", timeout=90, trust_env=False
        ) as client,
    ):
        catalog = client.get("catalog").raise_for_status().json()["games"]
        ids = {g["sid"] for g in catalog}
        teams = {n: i for g in catalog for i, n in g["teams"].items()}
        if not ids:
            raise SystemExit("No imported series")
        chosen = [teams["Cloud9"], teams["Sentinels"]]
        if "--extended" in sys.argv:
            for word in (
                "pacific",
                "emea",
                "china",
                "game changers",
                "latam",
                "brazil",
            ):
                found = next(
                    (
                        t
                        for g in catalog
                        if word in g["tournament"].casefold()
                        for t in g["teams"]
                        if t not in chosen
                    ),
                    None,
                )
                if found:
                    chosen.append(found)
        for t in chosen:
            subset = {g["sid"] for g in catalog if t in g["teams"]}
            for table in ("roster", "events", "rounds"):
                db.read_parquet(
                    [str(STATE / sid / (table + ".parquet")) for sid in subset]
                ).create_view(table, replace=True)
            for weapon in ("operator", "odin"):
                verify(db, client, t, weapon)
            if "--extended" in sys.argv:
                selections(db, client, t)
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
        support = [
            point for point in a["points"] if point["eid"] in cluster["event_ids"]
        ]
        assert len(support) == len(cluster["event_ids"])
        assert set(cluster["refs"]) == {point["rid"] for point in support}
        for axis in ("x", "y"):
            assert math.isclose(
                sum(p[axis] for p in support) / len(support),
                cluster[axis],
                abs_tol=1e-7,
            )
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
