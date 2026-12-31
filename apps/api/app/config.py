import os
import tempfile
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[3]
load_dotenv(ROOT / ".env")


def folder(key: str, default: str) -> Path:
    return (ROOT / Path(os.getenv(key, default)).expanduser()).resolve()


DATA = folder("STL_DATA_DIR", "../stl-hackathon-2026-grid-starter")
STATE = folder("STRATOS_STATE", "~/.stratos")
HOME = folder("STRATOS_HOME", "~/.stratos") if os.getenv("STRATOS_HOME") else None
if HOME and STATE == HOME / "state":
    temp = HOME / "temp"
    temp.mkdir(parents=True, exist_ok=True)
    tempfile.tempdir = str(temp)
    os.environ.update(TEMP=str(temp), TMP=str(temp), TMPDIR=str(temp))
