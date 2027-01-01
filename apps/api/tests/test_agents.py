from app.agents import ability, display, identity, registry


def test_agent_lookup():
    for slug, a in registry().items():
        assert identity(a["id"]) == identity(" " + a["name"] + " ") == slug
        assert all(ability(slug, v["name"]) == v for v in a["abilities"])
        assert a["role"] and a["portrait"].endswith("/" + slug + ".png")
    for raw in ("kay/o", "KAY/O", "kayo", "kay-o", "Kay O"):
        assert display(raw) == "KAY/O"
    assert identity("new!agent") == "new!agent"
    assert ability("new", "shear") is None
    assert ability("tejo", "shear") is None
    assert ability("vyse", "invalid") is None


def test_historical_abilities():
    assert ability("kay/o", "zero-point")["name"] == "ZERO/point"
    assert ability("astra", "stars")["slot"] == "Passive"
    assert ability("harbor", "cascade")["legacy"]
    assert (
        ability("harbor", "cascade")["icon"] != ability("harbor", "storm-surge")["icon"]
    )
    assert (
        ability("deadlock", "gravnet")["icon"]
        != ability("deadlock", "barrier-mesh")["icon"]
    )
