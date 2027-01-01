"""Shared Riot references. Never coerce absent coordinates to the origin."""

import json
import math
from functools import lru_cache

from app.config import ROOT
from app.grid import Row


@lru_cache(maxsize=1)
def references() -> dict[str, Row]:
    path = ROOT / "apps/web/src/catalog.json"
    if not path.is_file():
        return {}
    maps: dict[str, Row] = json.loads(path.read_text(encoding="utf8"))["maps"]
    return maps


def reference(name: str) -> Row | None:
    key = name.strip().casefold()
    if key in references():
        return references()[key]
    for slug, s in references().items():
        if key in (
            v.casefold()
            for v in (
                slug,
                s["id"],
                s["displayName"],
                s["assetPath"],
                *s["gridAliases"],
            )
        ):
            return s
    return None


def coefficients(name: str) -> list[float] | None:
    t: list[float] = (reference(name) or {}).get("transform") or []
    if (
        len(t) != 4
        or not all(isinstance(v, (float, int)) and math.isfinite(v) for v in t)
        or not t[0]
        or not t[2]
    ):
        return None
    return t


def project(
    name: str, x: float | None, y: float | None, *, inverse: bool = False
) -> tuple[float, float] | None:
    t = coefficients(name)
    if not t or x is None or y is None or not math.isfinite(x) or not math.isfinite(y):
        return None
    a, b, c, d = t
    return ((y - d) / c, (x - b) / a) if inverse else (y * a + b, x * c + d)


def inside(pt: tuple[float, float] | None) -> bool:
    return pt is not None and all(0 <= p < 1 for p in pt)
