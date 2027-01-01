# STRATOS 3.0

Use Coach mode for eleven core destinations. Open More tools or switch to Analyst to access specialist views. Press Ctrl K to search. In Overview, move across the trend or use arrow keys and Enter to inspect the sample. The global dashboard filters and the two-team preparation scope answer different questions.

For a walkthrough, choose Load demonstration workspace and then Generate Match Preparation. Expand a priority, compare recorded exceptions, or ask the preparation assistant about the selection. Use Draw on the preparation map, select a tool and drag on the canvas. To move or delete an annotation select an endpoint. Save board writes the current map and subject slot. Load board restores it. Save preparation separately to retain the report and notes. Use Present and arrow keys for a meeting. Escape exits. Use Full PDF to capture the current map view.

[Release notes](STRATOS_3_COMPLETION_REPORT.md) · [Design](DESIGN_SYSTEM.md) · [Known limitations](KNOWN_LIMITATIONS.md) · [Workflow benchmark](COACHING_BENCHMARK.md)

Open [Match preparation](http://127.0.0.1:3127/match-preparation) after starting the app. Select our team and an opponent, choose a map and generate an evidence-backed review. Review priorities, inspect the radar and compare two rounds from the evidence drawer. Save a private snapshot, add a practice item and use the browser print dialog to save either PDF. Preparation snapshots and practice items live in this browser profile. Original scouting reports and round notes remain in the local SQLite database.

See [features](FEATURE_AUDIT.md), [data dictionary](DATA_DICTIONARY.md), [calculation methods](METHODOLOGY.md), [demonstration setup](DEMO_DATA_SETUP.md) and [verification](QUALITY_CHECKLIST.md).

Local VALORANT scouting for Category 1 of [Sky's The Limit 2026](https://cloud9.devpost.com/). Choose a team, narrow the sample, inspect a pattern, open a supporting historical round, then save a brief for preparation. This is an independent hackathon project.

## Managed dataset

The configured Windows installation reads the full pinned VALORANT index. For locally configured startup use `py -3.12 scripts/run.py start`. Open [Settings](http://127.0.0.1:3127/settings) for ingestion progress, validation, retry and private quality export. See [installation and recovery](FULL_DATASET_INTEGRATION.md), [quality](DATA_QUALITY_REPORT.md), [validation](DATASET_VALIDATION.md) and [performance](PERFORMANCE_REPORT.md). Keep all data and exports outside Git.

## Standalone sample setup
Python 3.12, Node 24, npm and Git are required. Use an eligible local checkout as described in [DATA_SETUP.md](DATA_SETUP.md). From the repository root on Windows PowerShell run

```powershell
py -3.12 scripts/run.py setup
py -3.12 scripts/run.py ingest import --series 2748746 2775984 2819690 2843062
py -3.12 scripts/run.py ingest validate
py -3.12 scripts/run.py build
py -3.12 scripts/run.py start
```

Open [the dashboard](http://127.0.0.1:3127/dashboard). The local API serves [OpenAPI documentation](http://127.0.0.1:8127/docs). The preconfigured Windows workspace already has a separate .env and the managed import. Run start alone after a successful build. Stop with Ctrl+C before starting a second copy. On other platforms use python instead of py -3.12. The Makefile wraps the same commands. For example, `make ingest ARGS="import --available"`.

|Command for scripts/run.py|Purpose|
|---|---|
|setup|Create .venv, install pinned Python dependencies, check them and run npm ci|
|dev|Start local API and Next development server|
|ingest|Inspect, import, validate or summarize local series|
|generate|Regenerate TypeScript definitions from FastAPI OpenAPI|
|lint / typecheck / test|Ruff and ESLint, mypy and tsc, pytest and Vitest|
|build / start|Build or launch the production web client and local services|
|e2e|Use Chrome against the running real dataset|
|verify|Generate, check, build and run the browser workflow with an isolated synthetic test feed on free ports|

## Coach workflow
* Dashboard and scouting show eligible matches, maps, rounds, openings, utility and roster context. The team filter is the subject. The opponent filter restricts the games they played.
* Utility and Tactical map show heat or point layers, conditional aim vectors, local drawings, full screen, zoom, pan and PNG snapshots. The small map selector changes the displayed map. The global map selector restricts calculations. Tap a cast or choose an evidence row to open replay.
* Operator covers Operator and Odin freeze-end possession, consecutive holders, team loadout, opening outcomes, kill locations and timing. No purchase stream was found in the verified feeds.
* Patterns and Self-scouting rank repeated actions by supporting rounds. Open a spatial pattern for the underlying cluster. Compare supports team, player, side, date split, map and tournament comparisons.
* Historical replay uses real event timing, five speeds, event stepping, scrubbing, player state, bookmarks and notes. Analyst answers bounded coaching questions. Reports generate local snapshots with evidence, editable notes and browser print-to-PDF. Exports are private.
* Settings shows coverage and allows a browser-local filter preset. Ctrl+K searches teams and pages. No synthetic data is bundled into normal startup.

## Architecture and configuration
Next.js App Router and strict TypeScript render a Canvas map and React views. FastAPI validates filters. A streaming Python importer reconciles CSV metadata, Zstandard events and supplements, then writes series-partitioned Parquet. DuckDB reads selected partitions. SciPy indexes two-dimensional neighborhoods. SQLite stores notes and reports. A bounded cache holds recent analyses. See [architecture](ARCHITECTURE.md), [methods](METHODOLOGY.md), [capabilities](DATA_CAPABILITIES.md) and [audit](DATA_AUDIT.md).

Copy .env.example to .env and set STL_DATA_DIR and STRATOS_STATE to private locations. For an optional local OpenAI-compatible service on 127.0.0.1 port 11434, set STRATOS_MODEL and optionally STRATOS_KEY on the API server. With no model the analyst uses deterministic rules. API_ORIGIN is an optional Next build-process variable, defaulting to the local API. Keep .env out of Git. For Compose, set STL_DATA_DIR to an absolute path. Compose uses its own private volume. Build with `docker compose build`, load with `docker compose run --rm api python -m app.ingestion import --series 2748746` and launch with `docker compose up`. See [test status](TESTING.md) before relying on Docker.

## Scope and licensing
For one trusted coach on loopback only. There is no user authentication, tenant separation, public hosting or live telemetry. A shared deployment would need access controls, authorization for the data and a separate security review. Do not expose the evidence endpoints over the public internet. Analyses include only reconciled games. Patch-specific minimaps, continuous tracking, exact ability landings, weapon transactions and in-hand status are unavailable. Heatmaps are display-normalized. Use VOD to verify proposed responses. See [QA audit](QA_REPORT.md), [test instructions](TESTING.md) and [submission checklist](SUBMISSION.md).

Original code is [MIT licensed](LICENSE). Third-party rights and attribution are listed in [NOTICE.md](NOTICE.md). The GRID license is separate. Use data only for the hackathon and stop at the end of the licensed period. No endorsement by Riot Games, GRID or Cloud9 is implied.
