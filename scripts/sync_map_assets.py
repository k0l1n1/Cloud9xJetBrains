"""Offline by default. Restore only reviewed PNG entries from Riot's pinned ZIP."""

import argparse
import hashlib
import json
import struct
import zlib
from pathlib import Path
from typing import Any
from urllib.request import Request, urlopen

WEB = Path(__file__).resolve().parents[1] / "apps/web"
SOURCE = "https://valorant.dyn.riotcdn.net/x/content-catalog/PublicContentCatalog-release-13.05.zip"
type Spec = dict[str, Any]


def validate(data: bytes, asset: Spec) -> None:
    if hashlib.sha256(data).hexdigest() != asset["sha256"]:
        raise ValueError(
            "Unexpected file digest. Stage and review replacement separately."
        )
    if (
        not data.startswith(b"\x89PNG\r\n\x1a\n")
        or list(struct.unpack(">II", data[16:24])) != asset["size"]
    ):
        raise ValueError("Invalid PNG dimensions")


def download(asset: Spec) -> bytes:
    start = asset["offset"]
    size = asset["length"]
    req = Request(
        SOURCE,
        headers={
            "User-Agent": "STRATOS/3.1 (map integrity verifier)",
            "Range": f"bytes={start}-{start + size - 1}",
        },
    )
    with urlopen(req, timeout=45) as response:
        if response.status != 206:
            raise ValueError("Server did not honor ZIP range")
        raw = response.read(size + 1)
    if len(raw) != size:
        raise ValueError("Wrong byte count")
    return zlib.decompress(raw, -15) if asset["method"] == 8 else raw


def check(maps: dict[str, Spec], restore: bool = False, report: bool = False) -> int:
    failures = 0
    for slug, s in maps.items():
        if report:
            print(slug, s["id"], s["source"], s["calibrationStatus"], s["license"])
        for kind, suffix in (("minimap", ".png"), ("thumbnail", "_listview.png")):
            try:
                asset = s[kind]
                path = WEB / "public/catalog" / (slug + suffix)
                if not slug.isalnum() or asset["url"] != "/catalog/" + path.name:
                    raise ValueError("Unexpected asset name")
                if restore and not path.exists():
                    data = download(asset)
                    validate(data, asset)
                    path.parent.mkdir(exist_ok=True, parents=True)
                    with path.open("xb") as f:
                        f.write(data)
                validate(path.read_bytes(), asset)
            except (KeyError, ValueError, OSError, zlib.error) as exc:
                print(slug, kind, exc)
                failures += 1
    return failures


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ["check", "validate", "download-missing", "report"]:
        parser.add_argument("--" + arg, action="store_true")
    parser.add_argument(
        "--metadata",
        type=Path,
        help="Compare an extracted Riot PublicContentCatalog.json",
    )
    parser.add_argument(
        "--installed",
        action="store_true",
        help="Compare active GRID slugs (run in project venv)",
    )
    args = parser.parse_args()
    maps = json.loads((WEB / "src/catalog.json").read_text())["maps"]
    failures = check(maps, args.download_missing, args.report)
    if args.metadata:
        meta = json.loads(args.metadata.read_bytes())
        entries = {m["id"]: m for m in meta["maps"]}
        for slug, s in maps.items():
            m = entries.get(s["id"], {})
            if (
                [
                    m.get(k)
                    for k in (
                        "xMultiplier",
                        "xScalarToAdd",
                        "yMultiplier",
                        "yScalarToAdd",
                    )
                ]
                != s["transform"]
                or meta["version"] not in s["versions"]
                or m.get("name", {}).get("defaultText") != s["displayName"]
            ):
                print(
                    slug,
                    "Identity, version or transformation changed. Review before upgrading.",
                )
                failures += 1
    if args.installed:
        import sys

        sys.path.insert(0, str(WEB.parent / "api"))
        from app.analytics import library, revision
        from app.maps import reference

        for slug in {g.map for g in library(revision()).games}:
            if not reference(slug):
                print(slug, "Unknown identity")
                failures += 1
    print(len(maps), "references checked,", failures, "issues")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
