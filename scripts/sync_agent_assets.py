"""Offline audit and optional restore of reviewed Riot character catalog members."""

import argparse
import hashlib
import json
import sys
import zlib
from io import BytesIO
from pathlib import Path
from typing import Any
from urllib.request import Request, urlopen

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.agents import ability, identity, registry

WEB = Path(__file__).resolve().parents[1] / "apps/web"
DEST = WEB / "public/catalog"
type Entry = dict[str, Any]


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def validate(data: bytes, item: Entry) -> None:
    if digest(data) != item["sha256"]:
        raise ValueError("Digest differs from reviewed file")
    with Image.open(BytesIO(data)) as im:
        if (
            im.format != "PNG"
            or list(im.size) != item["size"]
            or im.convert("RGBA").getchannel("A").getextrema() != (0, 255)
        ):
            raise ValueError("Invalid PNG dimensions or alpha")


def restore(item: Entry) -> bytes:
    v = item["version"]
    url = f"https://valorant.dyn.riotcdn.net/x/content-catalog/PublicContentCatalog-release-{v}.zip"
    start, n = item["offset"], item["length"]
    req = Request(
        url,
        headers={
            "User-Agent": "STRATOS/3.2 asset verification",
            "Range": f"bytes={start}-{start + n - 1}",
        },
    )
    with urlopen(req, timeout=120) as res:
        if res.status != 206:
            raise ValueError("Range unavailable")
        raw = res.read(n + 1)
    if len(raw) != n:
        raise ValueError("Unexpected range length")
    data = zlib.decompress(raw, -15) if item["method"] == 8 else raw
    if digest(data) != item["sourceHash"]:
        raise ValueError("Source changed. Stage for review.")
    out = BytesIO()
    with Image.open(BytesIO(data)) as im:
        img = im.convert("RGBA")
        img.thumbnail((item["limit"], item["limit"]), Image.Resampling.LANCZOS)
        img.save(out, format="PNG")
    return out.getvalue()


def audit(
    entries: dict[str, Entry],
    restore_missing: bool,
    metadata: Path | None,
    report: bool,
) -> list[str]:
    errors = []
    refs = registry()
    used = set()
    source = json.loads(metadata.read_bytes()) if metadata else None
    if (
        source
        and source["version"]
        != json.loads((WEB / "src/agents.json").read_bytes())["version"]
    ):
        errors.append("Catalog version changed")
    for slug, s in refs.items():
        if report:
            print(
                s["name"],
                s["role"],
                sum(bool(v["icon"]) for v in s["abilities"]),
                "icons",
            )
        if identity(s["name"]) != slug or identity(s["id"]) != slug:
            errors.append(slug + " inconsistent identity")
        expected = {
            s["portrait"]: "Characters/" + s["id"] + "_small.png",
            s["roleIcon"]: None,
        }
        official = (
            next((x for x in source["characters"] if x["id"] == s["id"]), None)
            if source
            else None
        )
        if source and (not official or official["name"]["defaultText"] != s["name"]):
            errors.append(slug + " changed character")
        for v in s["abilities"]:
            if not ability(slug, v["name"]):
                errors.append(slug + " ambiguous ability")
            if official and not v.get("legacy"):
                names = {
                    k.lower(): a["name"]["defaultText"].strip()
                    for k, a in official["abilities"].items()
                }
                if names.get(v["slot"].lower()) != v["name"]:
                    errors.append(slug + " changed " + v["slot"])
            if v["icon"]:
                expected[v["icon"]] = "Abilities/" + s["id"] + "_" + v["slot"] + ".png"
            elif v["slot"] != "Passive":
                errors.append(slug + " missing " + v["name"])
            elif report:
                print("  No public passive icon:", v["name"])
        for url, member in expected.items():
            name = url.removeprefix("/catalog/")
            used.add(name)
            if name not in entries or (member and entries[name]["member"] != member):
                errors.append(name + " unexpected member")
    if used != set(entries):
        errors.append("Asset manifest and registry differ")
    for name, item in entries.items():
        path = (DEST / name).resolve()
        try:
            if not path.is_relative_to(DEST.resolve()) or path.suffix != ".png":
                raise ValueError("Invalid path")
            if restore_missing and not path.exists():
                data = restore(item)
                validate(data, item)
                path.parent.mkdir(parents=True, exist_ok=True)
                with path.open("xb") as f:
                    f.write(data)
            validate(path.read_bytes(), item)
        except (ValueError, OSError, zlib.error) as exc:
            errors.append(f"{name} {exc}")
    return errors


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ["check", "report", "validate", "installed", "download-missing"]:
        parser.add_argument("--" + option, action="store_true")
    parser.add_argument("--metadata", type=Path)
    args = parser.parse_args()
    assets = json.loads(Path(__file__).with_name("agent_assets.json").read_bytes())
    errors = audit(assets, args.download_missing, args.metadata, args.report)
    if args.installed:
        from app.analytics import agent_health, revision

        groups = agent_health(revision())
        for g in groups:
            if identity(g["agent"]) not in registry():
                errors.append("Unknown agent " + g["agent"])
            for s in g["abilities"]:
                if not s["mapped"]:
                    errors.append(g["agent"] + " unknown " + s["target"])
        print(len(groups), "installed identities")
    print(
        len(registry()),
        "playable agents,",
        len(assets),
        "files,",
        len(errors),
        "issues",
    )
    if errors:
        raise SystemExit("\n".join(errors))


if __name__ == "__main__":
    main()
