"""The comparison must separate a habit from what the agent normally does."""

from app import analytics, signature
from app import preparation as prep
from app.agents import registry
from sample import fixture


def test_verdict_shrinks_and_needs_teams():
    common = signature.verdict(100, 100, [0.9, 1.0, 1.0, 0.95, 1.0])
    assert common["label"] == "Common"
    rare = signature.verdict(70, 100, [0.1, 0.2, 0.0, 0.1, 0.1])
    assert rare["label"] == "Signature" and rare["above"] == 5
    # Three lucky rounds are pulled toward the other teams.
    assert signature.verdict(3, 3, [0.5] * 5)["edge"] < 0.1
    # A high average edge is not a signature when many teams exceed it.
    assert signature.verdict(60, 100, [0.9, 0.8, 0.0, 0.0, 0.0])["label"] == "Lean"
    # Most teams already do this, so a few low outliers cannot make it distinctive.
    assert signature.verdict(90, 90, [1.0, 1.0, 1.0, 0.1, 0.1])["label"] == "Common"
    assert signature.verdict(9, 9, [0.1] * 3)["label"] == "No peers"


def test_later_window_is_reported_separately():
    def found(rate, total, peer=0.1):
        return dict(
            validation=dict(rate=rate, total=total), peer=dict(rate=peer, label="")
        )

    assert signature.later(found(0.5, 30)) == "Held up"
    assert signature.later(found(0.12, 30)) == "Faded"
    assert signature.later(found(1, 9)) == "Untested"
    assert signature.later(found(1, 30, None)) == "Untested"


def test_plans_format_every_class():
    for kind in [*signature.CLASSES, "other", "Opening", "Operator"]:
        for side in ("attacker", "defender"):
            text = signature.plan(
                dict(
                    kind=kind if kind[0].isupper() else "Origin",
                    category=kind,
                    side=side,
                    title="x",
                    location="centered 9 m S of B",
                ),
                "Ana",
                "Trapwire",
            )
            assert all(
                "{" not in str(v) and "centered" not in str(v) for v in text.values()
            )
    known = {
        "".join(c for c in name.lower() if c.isalnum())
        for a in registry().values()
        for v in a["abilities"]
        for name in (v["name"], *v["aliases"])
    }
    assert set(signature.LOOKUP) <= known


def test_answer_uses_our_opposite_side():
    tool = dict(
        category="recon", hits=20, total=25, skill="Recon Bolt", side="attacker"
    )
    finding = dict(side="defender", counters=["recon", "deny"])
    weak = {**tool, "skill": "Haunt", "hits": 5}
    signature.respond([finding], [weak, {**tool, "side": "defender"}, tool])
    assert finding["answer"] == tool
    signature.respond([finding], [weak])
    assert finding["answer"] is None


def test_compare_counts_match_source_rounds(tmp_path, monkeypatch):
    monkeypatch.setattr(analytics, "STATE", tmp_path / "state")
    monkeypatch.setattr(signature, "TEAM_ROUNDS", 1)
    fixture(tmp_path / "input", analytics.STATE)
    base = dict(side="defender", agent="cypher", spot=None)
    near = (6215.0, 805.0)
    found = [
        {**base, "kind": "Timing", "title": "trapwire · early"},
        {**base, "kind": "Timing", "title": "trapwire · late"},
        {**base, "kind": "Origin", "title": "trapwire", "spot": near},
        {**base, "kind": "Origin", "title": "trapwire", "spot": (0.0, 0.0)},
        {**base, "kind": "Sequence", "title": "trapwire → trapwire"},
        {**base, "kind": "Operator", "title": "Freeze-end possession"},
        {**base, "agent": "sage", "kind": "Operator", "title": "Freeze-end possession"},
        {
            **base,
            "agent": "sage",
            "kind": "Opening",
            "title": "First kill",
            "spot": (5000.0, 3000.0),
        },
        {**base, "side": "attacker", "kind": "Timing", "title": "trapwire · early"},
    ]
    rates = signature.compare(
        found, [("test-map", "11")], "lotus", analytics.revision(), analytics.STATE
    )
    assert rates == [[1.0], [0.0], [1.0], [0.0], [0.0], [0.0], [1.0], [1.0], []]
    assert signature.compare(found, [], "lotus", 0, analytics.STATE) == [[]] * 9


def test_field_excludes_subject_and_player_filter():
    from app.models import Game, Player

    games = [
        Game.model_construct(
            sid=str(i),
            gid=str(i),
            date="2026-01-01",
            map="lotus",
            patch="",
            tournament="",
            teams={"1": "A", str(i): "B"},
            roster=[Player.model_construct(team="1", pid="p", agent="sova")],
        )
        for i in range(2, 5)
    ]
    scope = prep.Scope(team="2", opponent="1", map="lotus", player="nobody")
    assert {t for _, t in prep.field(games, scope, "1")} == {"2", "3", "4"}
    assert len([t for _, t in prep.field(games, scope, "2") if t == "1"]) == 3
