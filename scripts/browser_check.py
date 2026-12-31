"""Run Playwright with isolated synthetic state and stop both child processes."""

import os
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from run import PY, ROOT, WEB, run, web


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="stratos-") as t:
        state = Path(t) / "synthetic"
        os.environ.update(
            STRATOS_STATE=str(state),
            STRATOS_TEST="1",
            STRATOS_MODEL="",
            PYTHONPATH=str(ROOT / "apps/api"),
        )
        for port in (3127, 8127):
            import socket

            with socket.socket() as s:
                try:
                    s.bind(("127.0.0.1", port))
                except OSError as e:
                    raise SystemExit(
                        f"Port {port} in use. Stop the local app before running isolated verification."
                    ) from e
        run(PY, "apps/api/tests/sample.py")
        sys.path.insert(0, str(ROOT / "apps/api"))
        import uvicorn

        api = uvicorn.Server(
            uvicorn.Config(
                "app.main:app", host="127.0.0.1", port=8127, access_log=False
            )
        )
        worker = threading.Thread(target=api.run, daemon=True)
        worker.start()
        for _ in range(300):
            if api.started:
                break
            time.sleep(0.1)
        else:
            raise SystemExit("Synthetic API did not start.")
        frontend = subprocess.Popen(
            [
                "node",
                "node_modules/next/dist/bin/next",
                "start",
                "-H",
                "127.0.0.1",
                "-p",
                "3127",
            ],
            cwd=WEB,
        )
        try:
            for _ in range(60):
                try:
                    with urlopen(
                        "http://127.0.0.1:3127/api/v1/health", timeout=2
                    ) as response:
                        if response.status == 200:
                            break
                except URLError:
                    time.sleep(1)
            else:
                raise SystemExit("Services did not become healthy")
            web("e2e")
        finally:
            api.should_exit = True
            frontend.terminate()
            frontend.wait(timeout=12)
            worker.join(timeout=12)


if __name__ == "__main__":
    main()
