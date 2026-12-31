# JetBrains development evidence

Two command-line contributions were verified with Windows builds from JetBrains. The downloads matched the published SHA-256 checksums.

1. PyCharm 2025.3.1's Python helper wrapped pytest in TeamCity test service messages with per-test names, outcomes and durations. It ran the initial health test, the six-test streaming and numerical suite, the eight-test integration suite, and finally ten tests including chronological pattern review and trade windows. The four-round synthetic series traveled through the database, API, WebSocket and report store.
2. The unified PyCharm formatter reported a missing subscription. That attempt made no changes. [PyCharm Community](https://support.jetbrains.com/hc/en-us/articles/40035649964690-PyCharm-Community-Edition-is-discontinued-download-the-unified-PyCharm-instead) 2025.2.6.5 build PC-252.28539.186 then ran the [IDE formatter](https://www.jetbrains.com/help/pycharm/command-line-formatter.html) on scripts/browser_check.py. The IDE reported one file scanned and one formatted. The SHA-256 changed from 832001C571DCF25AA30F7214559F1E3DCBC3FF1089A906B1E72080AFFB20701A to 77F2A49A477DF2C3258EC6077FB3F2523EADB6E532FF9B451F2697A0A5CBA7F2 during this step. Ruff then applied repository conventions and the script received an API startup wait. These intermediate hashes describe the formatting step only.

Reproduce from PowerShell with a PyCharm installation and the STRATOS virtual environment.

```powershell
$env:PYTHONPATH = "$PWD\apps\api"
.\.venv\Scripts\python.exe "D:\StratosTools\PyCharm\plugins\python-ce\helpers\pycharm\_jb_pytest_runner.py" --path apps/api/tests -- -q
& "D:\StratosTools\Community\bin\pycharm64.exe" format -allowDefaults "$PWD\scripts\browser_check.py"
```

The machine-local transcripts are in the ignored .stratos-pycharm.log and .stratos-community.log. They contain machine-specific paths. Capture a fresh run for the submission. No interactive IDE session, Air, Junie, plugin authorship or sponsor approval is claimed.

The final helper run included an eleventh regression test checking cardinal directions and the unsupported-map fallback for cluster descriptions.
