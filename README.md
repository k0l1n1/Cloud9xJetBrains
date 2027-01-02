# STRATOS 4.1

Open **More tools → Utility** and expand **Teammate utility** to find recurring teammate casts within five seconds. Search by agent, skill or side. Compare supporting and other rounds before committing to a response.

Open **More tools → Operator** for the selected weapon’s map profile. Choose a side and kill window to filter the board. Review consecutive sole holders separately from kill activity. See [4.1 evidence definitions](TACTICAL_INTELLIGENCE.md).

**From a repeated opening to a timed practice session.** Choose a matchup and map, generate the brief, inspect supporting rounds, then test a response on the tactical board. Send a finding to Practice planner to assign roles and fit complete drills into a fixed time budget.

[Guided demo](DEMO_GUIDE.md) · [Coach workflow](COACHING_INTELLIGENCE.md) · [Training and backtesting](PREDICTION_METHODOLOGY.md) · [Validation](MODEL_VALIDATION_REPORT.md) · [Rehearsal](TACTICAL_SCENARIO_GUIDE.md) · [Release report](STRATOS_4_COMPLETION_REPORT.md)

The pre-series pick model refits locally from the installed catalog on first validation after an import. Data status shows both baselines and the final temporal test. Unqualified estimates stay hidden. Preparation templates, replay, drawings and drills work without a hosted language model. The archive describes historical play. See [installation](INSTALLATION.md), [deployment](DEPLOYMENT.md) and [limitations](KNOWN_LIMITATIONS.md).

**Turn historical VALORANT matches into a coaching plan you can check, rehearse and share with your team during an authorized review.**

STRATOS helps a coach answer three questions before a match. What does this opponent repeat? When do they break the pattern? What should we practice? Each preparation connects ranked findings to historical rounds, a tactical whiteboard and a printable briefing.

Built for the VALORANT scouting category of [Cloud9 × JetBrains Sky’s The Limit 2026](https://cloud9.devpost.com/). STRATOS runs locally for one trusted coach. The repository includes synthetic tests. Licensed GRID match files are distributed separately.

[Quick start](#quick-start) · [Coach walkthrough](#coach-walkthrough) · [Evidence and limits](#evidence-and-limits) · [Verification](#verification) · [Release notes](STRATOS_3_COMPLETION_REPORT.md)

## Coach walkthrough

With the [managed installation](FULL_DATASET_INTEGRATION.md) running, open [Match preparation](http://127.0.0.1:3127/match-preparation).

1. **Choose the matchup.** Select your team, opponent and map. **Load demonstration workspace** selects Cloud9, Sentinels and Lotus. Check the latest date and available series before generating.
2. **Generate Match Preparation.** STRATOS analyzes each team’s own recent map history. The default is ten eligible series per team. Use **Advanced filters** to narrow the period, tournament, patch, side, player or agent.
3. **Challenge a finding.** Select a repeated cast or timing. Open **Review evidence** to see supporting rounds, then **Show exceptions** to examine eligible rounds where it did not recur. Compare two replays on the same clock.
4. **Plan a response.** Ask about the selected preparation, review the proposed drill and its downside, then add it to the practice planner. Use **Draw** to mark a route on the map.
5. **Save and present.** Save the board and the preparation separately. Use **Present** and the arrow keys to lead a meeting. Press Esc to exit. Choose **One-page PDF** for a briefing or **Full PDF** to include the current map view and visible annotations.

The demo preset selects filters. Every result comes from the active import. A small sample may lack enough history to reproduce this walkthrough. See [demo setup](DEMO_DATA_SETUP.md) and the [three-minute script](DEMO_SCRIPT.md).

## Agents in 3.2

Open **Team compositions** to see lineup frequency, wins, recent player names and role filters. Select a portrait for utility analysis. **Data status → Agent health** shows identity, assets, ability coverage and links to observed events. The drawing tools now include agent and ability tokens. Use Move to reposition a token.

See [coverage](AGENT_COVERAGE_REPORT.md), [installation and repair](AGENT_REGISTRY.md), [ability mappings](ABILITY_MAPPING_REPORT.md), [sources](AGENT_ASSET_SOURCES.md) and [verification](AGENT_TEST_REPORT.md).

## Maps in 3.1

Open **Data status → Map health** to check artwork, latest matches and coordinate coverage. Expand a row to see excluded points and open the tactical map. Zoom, compare rounds, annotate and print from the same reference frame. Full screen includes map opacity. When a plan fails, retry it from the board. Unknown maps retain event review.

Run `py -3.12 scripts/sync_map_assets.py --check` to verify the local files offline. See [map coverage](MAP_COVERAGE_REPORT.md), [calibration](MAP_CALIBRATION_REPORT.md), [test results](MAP_TEST_REPORT.md), [registry](MAP_REGISTRY.md) and [sources](MAP_ASSET_SOURCES.md).

## What changed in 3.0

| Coaching task | Where to start |
|---|---|
| Find the right view | Coach mode shows 11 main destinations. Open **More tools** or switch to Analyst mode for specialist views and ranking details. Ctrl+K searches teams and pages. |
| Check a trend | On **Overview**, move across the rolling chart or use the arrow keys. Press Enter to inspect the underlying rounds. |
| Compare play styles | **Tactical DNA** shows seven rates, historical samples and team percentiles where the comparison population is sufficient. **Strategy evolution** compares nonoverlapping periods. |
| Review predictable play | **Predictability** and **Self-scouting** separate earlier discovery from later recurrence when enough series exist. Mark a pattern intentional, dismiss it or bookmark it. |
| Study utility and weapons | Explore cast origins, aim directions, timing, clusters, freeze-end Operator or Odin holdings and weapon-attributed kills. |
| Rehearse a variation | The whiteboard supports arrows, lines, freehand marks, zones, circles, text, numbered steps, undo and redo. Save up to three boards per subject and map. |
| Follow up after review | Filter drills by team and map. Move tasks from **To review** through **Planned**, **Practicing** and **Completed**. Reopen saved preparations from Overview. |
| Check coverage | **Data status** shows import health and lets a managed installation check the official GRID release. The check leaves the reviewed dataset unchanged. |

**Which matches count?** The dashboard’s opponent filter selects head-to-head games. Match preparation looks at each team independently, so it also works when the teams rarely meet.

## Quick start

Use Python 3.12, Node.js 24, npm and Git. Browser tests also require Chrome. Run the commands from the repository root in PowerShell. On other platforms substitute `python` for `py -3.12` using Python 3.12.

### Run the checks without GRID access

```powershell
git clone https://github.com/k0l1n1/Cloud9xJetBrains.git
Set-Location Cloud9xJetBrains
py -3.12 scripts/run.py setup
py -3.12 scripts/run.py verify
```

Keep ports 3127 and 8127 free for verification. The browser suite starts temporary services with an isolated synthetic feed and stops them afterward. Normal startup uses your configured data.

### Start an existing installation

If dependencies, data and the production build are already in place, run just the start command.

```powershell
py -3.12 scripts/run.py start
```

Open [Overview](http://127.0.0.1:3127/dashboard), [Data status](http://127.0.0.1:3127/data-status) or the [local API documentation](http://127.0.0.1:8127/docs). The launcher waits for [API health](http://127.0.0.1:8127/api/v1/health) before starting the web server. Stop both with Ctrl+C.

### Import authorized historical data

Read the [GRID starter license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) and [event rules](https://cloud9.devpost.com/rules) before obtaining any data. Choose one installation path.

- **Managed dataset** — Follow [full installation and recovery](FULL_DATASET_INTEGRATION.md) for the pinned release, integrity checks, resumable import and private storage. Use Settings to validate or retry existing inputs.
- **Standalone sample** — Follow [local data setup](DATA_SETUP.md) to prepare a separate authorized checkout. For a new installation, copy [`.env.example`](.env.example) to `.env` and configure private paths. Keep sample partitions separate from managed state.

After setup and checkout, the standalone sample uses these commands.

```powershell
py -3.12 scripts/run.py ingest import --series 2748746 2775984 2819690 2843062
py -3.12 scripts/run.py ingest validate
py -3.12 scripts/run.py build
py -3.12 scripts/run.py start
```

## Evidence and limits

The verified managed release covered **857 indexed series**, of which **815** contained usable games. The resulting sample contained **1,956 games, 40,010 rounds and 3,125,073 replay events**. These figures describe the tested release. Check the selected team’s latest match date before drawing conclusions about its current roster.

- **Spatial evidence.** Ability markers show interpolated caster origins. Aim vectors do not establish where an ability landed. All 13 maps have reference artwork, including Abyss, Corrode and Summit. Exact historical geometry may differ.
- **Weapon evidence.** Freeze-end inventory establishes possession at that instant. It cannot establish the purchase, equipped state, transfer or save. Kill markers show event locations.
- **Pattern evidence.** Repetition may be deliberate. A missing location that could conceal a hit is excluded from confirmed spatial exceptions. Later recurrence is historical evidence, not a forecast.
- **Assistant scope.** Calculations come from deterministic analytics. The preparation assistant handles bounded questions about the selected evidence. The general Analyst supports optional local topic routing. No hosted AI subscription is required.

[Statistical methods](METHODOLOGY.md) · [Data dictionary](DATA_DICTIONARY.md) · [Coverage and exclusions](DATA_QUALITY_REPORT.md) · [Known limitations](KNOWN_LIMITATIONS.md)

## Architecture and storage

Next.js, React and strict TypeScript render the interface and Canvas maps. FastAPI validates requests. A streaming Python importer reconciles GRID event records and ability supplements into series-partitioned Parquet. DuckDB queries selected partitions. SQLite stores scouting reports and round notes.

| Setting | Purpose |
|---|---|
| `STL_DATA_DIR` | Private GRID starter directory |
| `STRATOS_STATE` | Local Parquet partitions, audit markers and SQLite database |
| `STRATOS_HOME`, `STRATOS_SEED` | Optional managed root and original checkout for recovery |
| `API_ORIGIN` | Next.js build-time API destination, defaulting to `http://127.0.0.1:8127` |
| `STRATOS_MODEL`, `STRATOS_KEY` | Optional server-side settings for a compatible local service on port 11434 |

Preparation snapshots live in IndexedDB. Drawings, practice decisions and preferences use browser storage. Return with the same browser profile, hostname and port. Clearing site data can erase these items. **Save preparation** retains the report and its notes. **Save board** retains the drawing in the selected slot. Load that slot before printing an annotated report.

See [architecture](ARCHITECTURE.md), [design system](DESIGN_SYSTEM.md) and [JetBrains workflow](JETBRAINS.md).

## Verification

| Check | Recorded 3.0 result |
|---|---|
| Backend and frontend | 28 Python tests and 7 frontend tests passed |
| Browser workflows | 4 synthetic and 4 licensed-data Playwright workflows passed |
| Independent reconciliation | 80 finding and exception sets checked across 10 reference series |
| Layout review | 20 views checked at 8 viewport sizes |
| Production | Native Windows build and startup passed. Docker Compose configuration validated. Container startup remains unverified. |

Run `py -3.12 scripts/run.py <command>` for individual development tasks.

| Command | Purpose |
|---|---|
| `dev` | Start FastAPI and the Next.js development server |
| `generate` | Regenerate TypeScript API definitions |
| `lint`, `typecheck`, `test` | Run static checks or unit and integration tests |
| `build`, `start` | Build or launch the local production application |
| `e2e` | Exercise a running installation in Chrome |
| `verify` | Generate types, run checks and tests, build and exercise the synthetic workflow |

[Testing guide](TESTING.md) · [QA report](QA_REPORT.md) · [Feature audit](FEATURE_AUDIT.md) · [Performance](PERFORMANCE_REPORT.md) · [Coaching benchmark](COACHING_BENCHMARK.md)

### Optional Docker setup

Set `STL_DATA_DIR` to an absolute path to an authorized checkout. Compose uses a separate storage volume. Stop native services first to free the ports.

```powershell
docker compose build
docker compose run --rm api python -m app.ingestion import --series 2748746
docker compose up
```

## Privacy and licensing

Keep the application on loopback. It has no user authentication or tenant isolation. Keep credentials, source feeds, derived datasets, screenshots and reports private and outside Git. Use GRID data only within your authorized project scope and stop using it when access ends. See the [submission checklist](SUBMISSION.md) before distributing any demonstration materials.

Original code is covered by the [MIT license](LICENSE). GRID data and third-party assets retain their separate terms. See [third-party notices](NOTICE.md). STRATOS is an independent project with no endorsement implied by Riot Games, GRID or Cloud9.
