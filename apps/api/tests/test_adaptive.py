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
