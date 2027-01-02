"""Run with Python 3.12+ at the repository root."""

import os
import shutil
import subprocess
import sys
import time
import venv
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "apps/web"
API = ROOT / "apps/api"
PY = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
npm = shutil.which("npm.cmd" if os.name == "nt" else "npm") or "npm"
# Change both, with a matching API_ORIGIN build, to run beside another copy.
WEB_PORT = os.getenv("STRATOS_WEB_PORT", "3127")
API_PORT = os.getenv("STRATOS_API_PORT", "8127")
server = [
    str(PY),
    "-m",
    "uvicorn",
    "app.main:app",
    "--host",
    "127.0.0.1",
    "--port",
    API_PORT,
]


def run(*cmd: str | Path, cwd: Path = ROOT) -> None:
    subprocess.run(cmd, cwd=cwd, check=True)


def web(task: str) -> None:
    run(npm, "run", task, cwd=WEB)


def main(task: str, args: list[str]) -> None:
    if task == "setup":
        if not PY.exists():
            venv.create(ROOT / ".venv", with_pip=True)
        run(PY, "-m", "pip", "install", "-r", "requirements.txt")
        run(PY, "-m", "pip", "check")
        run(npm, "ci", cwd=WEB)
    elif task == "sample":
        # Fictional teams in their own folder. Licensed data is never read or replaced.
        state = ROOT / ".stratos-sample"
        os.environ.update(STRATOS_STATE=str(state), STRATOS_HOME="")
        run(PY, "scripts/sample_league.py", state)
        main("start", [])
    elif task in ("dev", "start"):
        api = subprocess.Popen(server, cwd=API)
        procs = [api]
        try:
            for _ in range(600):
                if api.poll() is not None:
                    raise RuntimeError(
                        "API exited during startup. Check the server log."
                    )
                try:
                    with urlopen(
                        f"http://127.0.0.1:{API_PORT}/api/v1/health", timeout=1
                    ) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(0.1)
            else:
                raise RuntimeError("Local API did not become ready")
            procs.append(
                subprocess.Popen(
                    [
                        "node",
                        "node_modules/next/dist/bin/next",
                        task,
                        "-H",
                        "127.0.0.1",
                        "-p",
                        WEB_PORT,
                        *(["--webpack"] if task == "dev" else []),
                    ],
                    cwd=WEB,
                )
            )
            while all(p.poll() is None for p in procs):
                time.sleep(1)
        finally:
            for p in procs:
                if p.poll() is None:
                    p.terminate()
    elif task == "generate":
        run(
            PY,
            "-c",
            "from app.main import app; import json,pathlib; pathlib.Path('openapi.json').write_text(json.dumps(app.openapi()))",
            cwd=API,
        )
        web("generate")
    elif task == "ingest":
        run(
            PY,
            "-m",
            "app.ingestion",
            *(args or ["import", "--series", "2748746"]),
            cwd=API,
        )
    elif task == "lint":
        run(PY, "-m", "ruff", "check", "apps/api", "scripts")
        run(PY, "-m", "ruff", "format", "--check", "apps/api", "scripts")
        web("lint")
    elif task == "test":
        run(PY, "-m", "pytest", "-q")
        web("test")
    elif task == "typecheck":
        run(PY, "-m", "mypy", "apps/api/app", "scripts")
        web("typecheck")
    elif task in ("build", "e2e"):
        web(task)
    elif task == "verify":
        for step in ["generate", "lint", "typecheck", "test", "build"]:
            main(step, [])
        run(PY, "scripts/browser_check.py")
    else:
        raise SystemExit(
            "Use setup, sample, dev, start, ingest, generate, lint, typecheck, test, build, e2e or verify"
        )


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
