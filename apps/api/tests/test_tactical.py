from app.analytics import CAST, KILL, tactical_details
from app.models import Filters, Game, Player, Round


def test_teammate_windows_and_weapon_openers():
    game = Game.model_construct(
        map="lotus",
        sid="one",
        roster=[
            Player.model_construct(pid=k, team="11", agent=a)
            for k, a in [("a", "vyse"), ("b", "tejo")]
        ],
    )
    rounds = [
        Round.model_construct(rid=k, gid="g", side="defender") for k in ["1", "2", "3"]
    ]

    def row(r, i, s, p="a", kind=CAST):
        return dict(
            rid=r,
            eid=i,
            sec=s,
            team="11",
            actor=p,
            target="arc-rose" if p == "a" else "guided-salvo",
            kind=kind,
            weapon="operator",
            x=0,
            y=0,
        )

    events = {
        r.rid: [
            row(r.rid, 1, -1),
            row(r.rid, 2, 0, "b"),
            row(r.rid, 3, 1),
            row(r.rid, 4, 1, "b"),
            row(r.rid, 5, 6 if r.rid != "3" else 6.01, "b"),
            row(r.rid, 6, 7, "b"),
            row(r.rid, 7, 20, "a", KILL),
            row(r.rid, 7, 20, "a", KILL),
        ]
        for r in rounds
    }
    events["1"].insert(0, row("1", 0, -2, "enemy", KILL))
    events["2"].append(row("2", 9, 41, "a", KILL) | {"x": None})
    chains, windows, leads = tactical_details(
        rounds, {"g": game}, events, Filters(team="11", player="a")
    )
    assert (
        len(chains) == 1
        and chains[0].refs == ["1", "2"]
        and leads[chains[0].pool] == ["1", "2", "3"]
    )
    assert chains[0].delay == 5 and chains[0].series == 1
    assert (
        windows[0].kills == 3
        and windows[0].openings == 2
        and windows[0].band == "20–40s"
    )
    assert windows[0].region_refs == ["1", "2", "3"]
    assert windows[1].located == 0 and not windows[1].region
    assert tactical_details(
        rounds, {"g": game}, events, Filters(team="11", player="a", stop=6)
    ) == ([], [], [])
