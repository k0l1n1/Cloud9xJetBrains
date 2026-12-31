"""GRID session reader. Only compressed input and compact observations persist."""

import csv
import math
from collections.abc import Iterator
from datetime import datetime
from pathlib import Path
from typing import Any

import msgspec
import orjson
import zstandard as zstd

type Row = dict[str, Any]


def checked(root: Path, relative: str) -> Path:
    path = (root / relative).resolve()
    if not path.is_relative_to(root.resolve()):
        raise ValueError("Path outside data directory")
    return path


def index(root: Path, file: str) -> Iterator[dict[str, str]]:
    with checked(root, file + ".csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            if row.get("title", "val") == "val":
                yield row


class PartialFreeze(Exception):
    """Replay the stream through the general state merger."""


class ProjectedEvent(msgspec.Struct):
    id: str
    type: str
    action: str
    includesFullState: bool
    actor: Row
    target: Row
    seriesState: msgspec.Raw = msgspec.Raw(b"null")


class ProjectedEnvelope(msgspec.Struct):
    id: str
    seriesId: str
    sequenceNumber: int
    occurredAt: str
    events: list[ProjectedEvent]


decoder_projection = msgspec.json.Decoder(ProjectedEnvelope)


def project_event(data: bytearray) -> Row:
    env = decoder_projection.decode(data)
    out = msgspec.structs.asdict(env)
    events = []
    for item in env.events:
        e = msgspec.structs.asdict(item)
        if item.type == "round-ended-freezetime":
            if not item.includesFullState:
                raise PartialFreeze
            if bytes(item.seriesState) == b"null":
                raise ValueError("Freeze snapshot missing")
            e["seriesState"] = orjson.loads(bytes(item.seriesState))
        else:
            e["seriesState"] = {}
        events.append(e)
    out["events"] = events
    return out


def records(file: Path, projected: bool = False) -> Iterator[Row]:
    # zstandard.open can silently return EOF on an incomplete frame.
    with file.open("rb") as stream:
        decoder = zstd.ZstdDecompressor().decompressobj()
        carry = bytearray()
        line = 0
        while chunk := stream.read(8192):
            if decoder.eof:
                raise ValueError("Unexpected extra zstd frame")
            carry.extend(decoder.decompress(chunk))
            if decoder.unused_data:
                raise ValueError("Trailing bytes in zstd stream")
            *parts, carry = carry.split(b"\n")
            for part in parts:
                line += 1
                yield project_event(part) if projected else parse(part, line)
        if not decoder.eof:
            raise ValueError("Truncated zstd stream")
        if carry:
            yield project_event(carry) if projected else parse(carry, line + 1)


def parse(data: bytearray, line: int) -> Row:
    try:
        obj = orjson.loads(data)
    except ValueError as exc:
        raise ValueError(f"Malformed JSON on line {line}") from exc
    if not isinstance(obj, dict):
        raise ValueError(f"Object expected on line {line}")
    return obj


def merge(state: Row, patch: Row) -> Row:
    for key, value in patch.items():
        old = state.get(key)
        if isinstance(value, dict) and isinstance(old, dict):
            merge(old, value)
        elif (
            isinstance(value, list)
            and isinstance(old, list)
            and all(isinstance(v, dict) and "id" in v for v in value + old)
        ):
            lookup = {v["id"]: v for v in old}
            for v in value:
                if v["id"] in lookup:
                    merge(lookup[v["id"]], v)
                else:
                    old.append(v)
                    lookup[v["id"]] = v
        else:
            state[key] = value
    return state


def utc(raw: str) -> int:
    dt = datetime.fromisoformat(raw)
    if dt.utcoffset() is None:
        raise ValueError("Missing timestamp offset")
    return round(dt.timestamp() * 1000)


def point(obj: Row | None) -> tuple[float | None, float | None]:
    if obj and all(
        isinstance(obj.get(k), (int, float)) and math.isfinite(obj[k])
        for k in ("x", "y")
    ):
        return float(obj["x"]), float(obj["y"])
    return None, None


def inventory(p: Row) -> list[str] | None:
    inv = p.get("inventory")
    if not isinstance(inv, dict):
        return None
    items = inv.get("items")
    if not isinstance(items, list) or any(
        not isinstance(it, dict)
        or type(it.get("quantity")) is not int
        or it["quantity"] < 0
        or not isinstance(it.get("id"), str)
        for it in items
    ):
        return None
    return sorted({it["id"] for it in items if it["quantity"] > 0})


def cast_info(s: Row | None, event: Row, gid: str, raw: str) -> Row:
    if s is None:
        return {"quality": "unmatched"}
    if s.get("ability") is not None and s["ability"] != event["target"]["id"]:
        return {"quality": "mismatch"}
    if (s.get("game_id"), s.get("player_id"), s.get("occurred_at")) != (
        gid,
        event["actor"]["id"],
        raw,
    ):
        return {"quality": "mismatch"}
    q = s.get("quality", "unknown")
    details = dict(slot=s.get("slot"), charges=s.get("charges_consumed"))
    if q != "ok":
        return {"quality": q, **details}
    sample = s.get("interpolated") or {}
    vx, vy = point(sample.get("velocity"))
    x, y = point(sample.get("position"))
    dx, dy = point(sample.get("view"))
    return dict(
        x=x,
        y=y,
        dx=dx,
        dy=dy,
        vx=vx,
        vy=vy,
        vz=(sample.get("velocity") or {}).get("z"),
        z=(sample.get("position") or {}).get("z"),
        dz=(sample.get("view") or {}).get("z"),
        **details,
        quality=q if x is not None else "missing_position",
    )


def envelopes(
    path: Path, sid: str, projected: bool = False
) -> Iterator[tuple[int, Row]]:
    session = 0
    last = 0
    seen: set[str] = set()
    for env in records(path, projected):
        if (
            not isinstance(env.get("events"), list)
            or not env["events"]
            or str(env.get("seriesId")) != sid
            or not isinstance(env.get("sequenceNumber"), int)
        ):
            raise ValueError("Invalid envelope")
        if env["id"] in seen:
            continue
        seen.add(env["id"])
        if any(e["type"] == "grid-started-feed" for e in env["events"]):
            last = 0
            session += 1
        if session == 0 or env["sequenceNumber"] != last + 1:
            raise ValueError(f"Noncontiguous sequence at {last + 1}")
        last += 1
        yield session, env


def undo(events: list[Row], kind: str, actor: str, target: str) -> bool:
    for i in range(len(events) - 1, -1, -1):
        e = events[i]
        if (e["kind"], e["actor"], e["target"]) == (kind, actor, target):
            events.pop(i)
            return True
    return False
