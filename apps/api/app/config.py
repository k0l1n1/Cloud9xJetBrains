import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[3]
load_dotenv(ROOT / ".env")


def folder(key: str, default: str) -> Path:
    return (ROOT / Path(os.getenv(key, default)).expanduser()).resolve()


DATA = folder("STL_DATA_DIR", "../stl-hackathon-2026-grid-starter")
STATE = folder("STRATOS_STATE", "~/.stratos")
