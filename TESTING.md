# Verification

For the full licensed installation use [the validation procedure](DATASET_VALIDATION.md). Configure the managed shell first to keep browser artifacts private. With the production services running, set `$env:STRATOS_FULL="1"` before `py -3.12 scripts/run.py e2e`. This adds full-index assertions to the real Chrome workflow. Unset that flag before isolated verification.

Run from the project root with Python 3.12, Node 24 and a local Chrome installation. Windows used py -3.12. The repository's CI installs Chromium instead of Chrome. Stop local servers before running verify.

```powershell
py -3.12 scripts/run.py setup
py -3.12 scripts/run.py verify
py -3.12 scripts/run.py ingest validate
.\.venv\Scripts\python.exe scripts\audit.py
.\.venv\Scripts\python.exe scripts\source_check.py
```

For private end-to-end and timing checks, start the prepared production build with py -3.12 scripts/run.py start. In a second terminal run the following.

```powershell
py -3.12 scripts/run.py e2e
.\.venv\Scripts\python.exe scripts\benchmark.py
.\.venv\Scripts\python.exe scripts\metrics_check.py
```

The private test expects Cloud9, Sentinels and a Lotus meeting. It creates and deletes its own QA report and stores temporary screenshots and a PDF under ignored test-results. The isolated test uses North and South, independently generated four-round test data, a temporary directory and the production frontend. No licensed data is needed in CI.

The independent source check expects the original files and supplements for the selected sample. The metrics check needs the same private sample as the running API and Python assertions enabled. See [the audit](QA_REPORT.md) for current results.

## Results on the development machine
* Verified npm ci against the checked-in lockfile and pip check against the pinned Python environment. OpenAPI generation, Ruff lint and format checks, strict mypy, ESLint, TypeScript, Vitest and the Next.js webpack production build ran locally.
* Backend suite covers parsing, validation, zstd truncation, partial merging, duplicate envelopes, session resets, correction matching, metadata and cast joins, UTC, window bounds, possession, trade timing, distinct-round density clusters, site references, later-date evaluation, idempotent import, Parquet reconciliation, API filters, replay WebSocket, missing supplements, the rules assistant and SQLite report edits. Twenty tests passed after the audit. Starlette emitted a test-client deprecation warning for httpx.
* Six Vitest tests passed covering formatting, zero denominators, query filters, calibrated and fallback coordinates and replay checkpoint equivalence.
* Playwright exercised the synthetic workflow and a private licensed-data workflow. It checks rendered metrics, team/opponent/map/ability filters, heatmap controls, evidence, replay steps and seeking, weapon selection, player comparison, assistant, reports and a nonempty print PDF. It detects page errors, console errors and HTTP failures. Widths checked were 1920, 1440, 1366, 820 and 390. A separate local export was rendered via Poppler and reviewed. A browser print action was instrumented and Chrome's PDF renderer created the file. OS print-dialog interaction was not automated.
* The private batch validated 82 series, 206 games and 4,343 rounds. See DATA_AUDIT.md. That batch is now the historical comparison baseline.
* Compose configuration parsed. Docker Desktop recovered during the audit. The image build was stopped when the host system drive fell below 1 GB free. Container startup and behavior remain unverified. The GitHub Actions file has not been run remotely. No paid or external model was used. A live loopback model remains untested.

## Performance
Windows, Intel Core i5-1235U, 12 logical processors, 8 GB installed memory, Python 3.12, Node 24.21.0, local Chrome. Two licensed-data production runs measured 1,618 and 2,659 ms from Playwright navigation to four dashboard cards with a prewarmed Cloud9 analysis. This excludes API startup and does not time the final canvas paint. Ten sequential cached calls via loopback including the 5,196,050-byte JSON response measured 57.37 ms median and 73.81 ms maximum in the final run. Another run under load measured 197 ms median. Initial uncached computation exceeded three seconds. The API now precomputes the home analysis during startup. Development navigation under memory pressure took up to 38 seconds. The isolated browser workflow took 0.76 to 23.02 seconds to reach the cards in different runs. Startup is sensitive to machine load. These measurements cannot establish a sub-second guarantee for new filters or different datasets.

## Limitations
No exhaustive fault injection, load test, long replay memory profile, screen reader audit, continuous movement reconstruction, live feed, cross-browser certification or map-by-patch alignment guarantee. The UI clips analytical point responses to the first 30,000 when applicable and surfaces a warning. Rates use the complete selected set. Round history, materialized analyses and the roster catalog are intended for a local coach. The browser uses the HTTP replay endpoint, so it has no live WebSocket reconnection loop. The optional model routes intents only, and free-form dialogue and arbitrary queries are outside its scope. Some aggregates share one versioned analysis endpoint. A dedicated endpoint for every suggested view was unnecessary for the local UI.

## STRATOS 2.0 preparation checks

The isolated verify command uses synthetic data and includes the original coaching workflow, preparation and error recovery. The latter two specs check date and scope round trips, navigation, stale selections, an injected HTTP 503, retry, comparison, keyboard radar controls, saved snapshots, exports and tasks. Keep real-data Playwright output private.

With the managed environment configured, the production services up and the licensed release available, run the following separately from isolated tests.

```powershell
$env:STRATOS_FULL="1"
py -3.12 scripts/run.py e2e
./.venv/Scripts/python.exe scripts/check_preparation.py
Remove-Item Env:STRATOS_FULL
```

The private script expects ten eligible opponent series on the reference map. It compares catalog membership, SQL counts and all five finding families, checks hit identities and split arithmetic, then reconciles all included feed files with the independent decoder. The reference scope is described in [demo setup](DEMO_DATA_SETUP.md). Use an authorized browser profile. Inspect the two A4 PDFs, including chart labels, dates, exercise checkboxes, context and notes. A byte-length assertion alone cannot check pagination.

## Studio regression

The additional studio spec opens historical evidence, prepares a report, inspects an observed exception when using the full import, queries the selected profile, saves a task and note, draws and restores a board, uses meeting controls and exports an annotated A4 report. The edge spec intercepts one evidence GET to test recovery. The dashboard workflow opens Analyst mode to access the retained specialist tools. The completion report distinguishes workflow assertions from manual and private checks.
