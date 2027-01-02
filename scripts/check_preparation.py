"""Private end-to-end checks. Run only on the licensed local machine."""

import os
import sys
import time
from collections import Counter
from pathlib import Path

import duckdb
import httpx
from source_check import check

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.config import DATA, STATE
from app.grid import index


def main() -> None:
    with (
        httpx.Client(
            base_url=os.getenv("API_ORIGIN", "http://127.0.0.1:8127") + "/api/v1/",
            trust_env=False,
            timeout=60,
        ) as client,
        duckdb.connect(config={"threads": 1, "memory_limit": "192MB"}) as db,
    ):
        teams = {
            name: k for k, name in client.get("teams").raise_for_status().json().items()
        }
        s = dict(team=teams["Cloud9"], opponent=teams["Sentinels"], map="lotus")
        for _ in range(3):
            t = time.perf_counter()
            res = client.post("preparation", json=s).raise_for_status()
            print(
                "request ms",
                round((time.perf_counter() - t) * 1000),
                res.headers.get("content-length"),
                flush=True,
            )
        data = res.json()
        p = data["rival"]
        assert set(p["series"]).isdisjoint(data["past"]["series"])
        assert len(p["series"]) == 10
        rows = {r["series_id"]: r for r in index(DATA, "val/series")}
        games = client.get("catalog").raise_for_status().json()["games"]
        ids = list(
            dict.fromkeys(
                g["sid"]
                for g in games
                if g["map"] == s["map"] and s["opponent"] in g["teams"]
            )
        )[:10]
        assert set(ids) == set(p["series"])
        gids = [g["gid"] for g in games if g["sid"] in ids and g["map"] == s["map"]]
        for table in ("roster", "events", "rounds"):
            db.read_parquet(
                [str(STATE / i / (table + ".parquet")) for i in ids]
            ).create_view(table)
        actual = db.execute(
            """select rid, countif(kind='player-used-ability'),countif(kind='player-used-ability' and x is not null)
            from rounds left join events using(rid) where list_contains(?,gid) and team=? group by rid""",
            [gids, s["opponent"]],
        ).fetchall()
        assert len(actual) == len(p["rounds"])
        assert sum(r[1] for r in actual) == p["casts"]
        assert sum(r[2] for r in actual) == p["mapped"]
        # Independently rank the original observations before applying any player filter.
        db.execute(
            """create temp table sample as
            select p.*,r.sid from roster p join rounds r using(rid)
            where list_contains(?,r.gid) and p.team=?""",
            [gids, s["opponent"]],
        )
        db.execute(
            """create temp table obs as
            select e.*, case when sec<0 then 'buy' when sec<20 then 'early'
            when sec<60 then 'mid' else 'late' end as phase,
            row_number() over(partition by rid,actor,kind order by stamp,seq,ordinal) as idx,
            row_number() over(partition by rid,kind order by stamp,seq,ordinal) as pos
            from events e where rid in (select rid from sample)
            and kind in ('player-used-ability','player-killed-player')"""
        )
        later = set(ids[:3])
        assert later == set(p["series"][-3:])
        for f in p["findings"]:
            assert f["hits"] == len(set(f["refs"])) and set(f["refs"]) <= set(
                f["eligible"]
            )
            assert f["hits"] == f["discovery"]["hits"] + f["validation"]["hits"]
            kind = f["kind"]
            uncertain = set()
            if kind in ("Origin", "Opening"):
                uncertain = {
                    r[0]
                    for r in db.execute(
                        """select distinct rid from obs where actor=? and (x is null or y is null)
                and ((?='Opening' and kind='player-killed-player' and pos=1)
                or (?='Origin' and kind='player-used-ability' and target=?))""",
                        [f["player"], kind, kind, f["title"]],
                    ).fetchall()
                }
            assert (
                set(f["exceptions"]) == set(f["eligible"]) - set(f["refs"]) - uncertain
            )
            assert len(f["exceptions"]) == len(set(f["exceptions"]))
            if kind != "Origin":
                args = [f["player"], f["agent"], f["side"]]
                eligible = dict(
                    db.execute(
                        """select rid,sid from sample where pid=? and agent=? and side=?
                    and (? != 'Operator' or items is not null)""",
                        [*args, kind],
                    ).fetchall()
                )
                assert (
                    set(eligible) == set(f["eligible"]) and len(eligible) == f["total"]
                )
                if kind == "Operator":
                    pairs = db.execute(
                        """select rid,null from sample where pid=? and agent=? and side=?
                        and list_contains(items,'operator')""",
                        args,
                    ).fetchall()
                elif kind == "Timing":
                    skill, phase = f["title"].rsplit(" · ", 1)
                    pairs = db.execute(
                        """select rid,eid from obs where list_contains(?,rid) and actor=?
                        and kind='player-used-ability' and target=? and phase=?""",
                        [list(eligible), args[0], skill, phase],
                    ).fetchall()
                elif kind == "Sequence":
                    a, b = f["title"].split(" → ")
                    pairs = db.execute(
                        """select rid,unnest([a.eid,b.eid]) from obs a join obs b using(rid,actor,kind)
                        where list_contains(?,rid) and actor=? and kind='player-used-ability'
                        and a.idx=1 and b.idx=2 and b.sec<20 and a.target=? and b.target=?""",
                        [list(eligible), args[0], a, b],
                    ).fetchall()
                else:
                    assert kind == "Opening"
                    pairs = db.execute(
                        """select o.rid,o.eid from obs o join obs ref
                        on floor(o.x/500)=floor(ref.x/500) and floor(o.y/500)=floor(ref.y/500)
                        where ref.eid=? and list_contains(?,o.rid) and o.actor=?
                        and o.kind='player-killed-player' and o.pos=1""",
                        [f["events"][0], list(eligible), args[0]],
                    ).fetchall()
                assert {r for r, _ in pairs} == set(f["refs"])
                assert {e for _, e in pairs if e} == set(f["events"])
                assert {r for r, _ in pairs if eligible[r] in later} == set(
                    f["validation"]["refs"]
                )
                continue
            x, y = db.execute(
                "select x,y from events where eid=?", [f["events"][0]]
            ).fetchall()[0]
            expected = db.execute(
                """select p.rid,e.eid,r.sid from roster p join rounds r using(rid)
                left join events e on e.rid=p.rid and e.actor=p.pid and kind='player-used-ability'
                and target=? and floor(e.x/500)=floor(?/500) and floor(e.y/500)=floor(?/500)
                where list_contains(?,r.gid) and p.pid=? and p.agent=? and p.side=? and p.team=?""",
                [
                    f["title"],
                    x,
                    y,
                    gids,
                    f["player"],
                    f["agent"],
                    f["side"],
                    s["opponent"],
                ],
            ).fetchall()
            assert {r for r, _, _ in expected} == set(f["eligible"])
            assert {eid for r, eid, _ in expected if eid} == set(f["events"])
            assert {r for r, eid, _ in expected if eid} == set(f["refs"])
            assert {
                r for r, eid, sid in expected if eid and sid in p["series"][-3:]
            } == set(f["validation"]["refs"])
        print(
            "Findings checked",
            len(p["findings"]),
            Counter(f["kind"] for f in p["findings"]),
            flush=True,
        )
        counts: Counter[str] = Counter()
        for sid in ids:
            counts.update(check(rows[sid]))
        assert not any(k.startswith("error") for k in counts)
        print("Source reconciliation", dict(counts))


if __name__ == "__main__":
    main()
