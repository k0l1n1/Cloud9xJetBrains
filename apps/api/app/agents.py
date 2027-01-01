"""Reference identities are independent of original GRID evidence keys."""

import json
import re
from functools import lru_cache

from app.config import ROOT
from app.grid import Row


@lru_cache(maxsize=1)
def registry() -> dict[str, Row]:
    data: dict[str, Row] = json.loads((ROOT / "apps/web/src/agents.json").read_bytes())[
        "agents"
    ]
    return data


@lru_cache(maxsize=1)
def aliases() -> dict[str, str]:
    result: dict[str, str] = {}
    for slug, a in registry().items():
        for name in (slug, a["id"], a["name"], *a["aliases"]):
            key = name.strip().lower()
            if result.setdefault(key, slug) != slug:
                raise ValueError("Conflicting agent aliases")
    return result


def identity(raw: str) -> str:
    key = raw.strip().lower()
    return aliases().get(key, raw)


def display(raw: str) -> str:
    return str(registry().get(identity(raw), {}).get("name", raw))


def ability(agent: str, target: str) -> Row | None:
    def key(s: str) -> str:
        return re.sub(r"[^a-z0-9]", "", s.lower())

    ref = registry().get(identity(agent))
    if not ref or not key(target):
        return None
    matches = [
        v
        for v in ref["abilities"]
        if any(key(n) == key(target) for n in [v["name"], *v["aliases"]])
    ]
    return matches[0] if len(matches) == 1 else None
