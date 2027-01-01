import math

from app.analytics import anchor
from app.maps import inside, project, reference, references


def test_reference_frames():
    for slug, s in references().items():
        assert reference(" " + slug.upper() + " ") is s
        assert reference(s["id"]) is reference(s["assetPath"]) is s
        assert set(s["sites"]) == set(s["labels"])
        for label, xy in s["sites"].items():
            uv = project(slug, *xy)
            assert uv and inside(uv)
            inverse = project(slug, *uv, inverse=True)
            assert inverse and math.dist(xy, inverse) < 1e-8
            assert anchor(slug, *xy).endswith("near " + label)
            assert inside(project(slug, *s["labels"][label]))
    assert reference("Summit") is not reference("Abyss")
    assert reference("unknown") is None
    assert project("unknown", 0, 1) is None


def test_bad_coordinates():
    for x in [float("nan"), math.inf, None]:
        assert project("abyss", x, 1) is None
    assert not inside(project("corrode", 100000, 1))
    assert not inside((1, 0))
    assert not inside((0, -0.01))
    assert inside((0, 0))
    assert anchor("abyss", 100000, 0).endswith("cm")
