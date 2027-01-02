from app.preparation import take, vulnerabilities


def test_screen_retains_losses():
    ids = [str(i) for i in range(40)]

    def profile(n):
        return dict(
            rounds=dict.fromkeys(ids),
            dna=[
                dict(
                    series=5, rate=n / 40, total=40, hits=n, eligible=ids, refs=ids[:n]
                )
            ]
            * 7,
        )

    changes = [dict(status="Inconclusive")] * 7
    a = profile(15)
    assert vulnerabilities(a, profile(20), changes)[0]["refs"] == ids[15:]
    assert not vulnerabilities(a, profile(16), changes)
    a["dna"][4]["series"] = 2
    assert not vulnerabilities(a, profile(20), changes)
    assert take([], 0) == []


def test_rolling_holdout():
    from app.forecast import estimates, evaluate, scores
    from app.models import Game, Player

    assert scores([(0.5, 1), (0.5, 0)])["brier"] == 0.25
    assert estimates(0, 0, 1, 2) == (0.5, 0.5, 0.5)
    games = [
        Game.model_construct(
            sid=str(i),
            gid=str(i),
            date=f"2025-01-{i:02}",
            map="test",
            teams={"t": "A"},
            roster=[Player.model_construct(team="t", agent=n) for n in "abcde"],
        )
        for i in range(1, 21)
    ]
    result = evaluate(games)
    assert result == evaluate(list(reversed(games)))
    assert result["maps"]["test"]["test"][0]["n"] == 4
    assert result["maps"]["test"]["teams"]["t"]["probability"] is None
    games[-1].roster[0].agent = "z"
    changed = evaluate(games)
    assert changed["maps"]["test"]["validation"] == result["maps"]["test"]["validation"]
    assert changed["fingerprint"] != result["fingerprint"]
    assert evaluate([])["maps"] == {}
