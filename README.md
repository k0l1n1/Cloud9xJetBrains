# STRATOS

**Find what an opponent does that other teams do not, then practice the answer.**

Every Viper places her wall. A coach does not need software to say so. STRATOS compares each habit with every other team on the same agent, map and side, and shows only what stands out. Each card answers four questions.

1. **What is different?** The team’s rate beside the average of other teams, with round counts.
2. **Is it recent?** Earlier and recent series side by side, with rounds, dates and patches. Habits that dropped are listed separately.
3. **What can we do?** A response for that ability, what happened when earlier opponents answered near that spot, and an ability our own players already use.
4. **Where is the proof?** Open the rounds, or only the rounds lost with this habit.

**Would it have helped?** The past match check scouts the team again using only earlier days, then opens the real match. Across 37 held-out matches, 62% of testable habits were seen again, in 41% of rounds against 19% for other teams. See [validation](docs/MODEL_VALIDATION.md).

Built for VALORANT and Game Changers coaches in Category 1 of [Cloud9 × JetBrains Sky’s The Limit 2026](https://cloud9.devpost.com/). It covers utility placement, Operator positions over time, round situations and lineups, and applies the same analysis to our own team with **Self-scouting**. STRATOS runs locally for one trusted coach. Licensed GRID match files are distributed separately.

[Quick start](#quick-start) · [How the comparison works](METHODOLOGY.md#signature-habits) · [Demo script](docs/THREE_MINUTE_DEMO_SCRIPT.md) · [Limitations](docs/KNOWN_LIMITATIONS.md) · [JetBrains tools](JETBRAINS.md) · [Security](SECURITY.md) · [All documentation](docs/README.md)

## Coach walkthrough

With the [managed installation](docs/FULL_DATASET_INTEGRATION.md) running, open [Match preparation](http://127.0.0.1:3127/match-preparation).

1. **Choose the matchup.** Select your team, opponent and map, or **Load demonstration workspace**. Check the latest date before generating.
2. **Read the three cards.** Each one shows where the player stood, how often, and how often other teams do the same.
3. **Watch the proof.** Open **Watch rounds**, then **Rounds lost**. Those rounds show the habit, not proof of why they were lost.
4. **Test it.** **Past match check** shows which habits would have been right before the last five matches.
5. **Share the plan.** Edit the **Team call sheet**, then **Copy for the team**.
6. **Practice the answer.** **Practice this** sends the drill to the planner, which fits drills into a fixed time budget. Use **Draw** to mark the route on the map.
7. **Go deeper.** The **Operator** tab shows where the holder was first seen in each part of the round. **Find similar rounds** in the evidence panel finds comparable rounds to play side by side.
8. **Present it.** Use **Present** and the arrow keys in a team meeting, or print the **One-page PDF**.

Results come from the active import. Teams with little history show repetition without a comparison, and say so.

## Quick start

Use Python 3.12, Node.js 24, npm and Git. Browser tests also require Chrome. Run the commands from the repository root in PowerShell. On other platforms substitute `python` for `py -3.12` using Python 3.12.

### Try it without GRID access

```powershell
git clone https://github.com/k0l1n1/Cloud9xJetBrains.git
Set-Location Cloud9xJetBrains
py -3.12 scripts/run.py setup
py -3.12 scripts/run.py build
py -3.12 scripts/run.py sample
```

This creates a fictional league in `.stratos-sample` and opens the full interface at [Match preparation](http://127.0.0.1:3127/match-preparation). Try Harbor Foxes against Night Lanterns on Lotus. Every screen says the data is fictional. Night Lanterns were given two habits on purpose, so you can check that STRATOS finds them.

### Run the checks

```powershell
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

- **Managed dataset** — Follow [full installation and recovery](docs/FULL_DATASET_INTEGRATION.md) for the pinned release, integrity checks, resumable import and private storage. Use Settings to validate or retry existing inputs.
- **Standalone sample** — Follow [local data setup](docs/DATA_SETUP.md) to prepare a separate authorized checkout. For a new installation, copy [`.env.example`](.env.example) to `.env` and configure private paths. Keep sample partitions separate from managed state.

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

[Statistical methods](METHODOLOGY.md) · [Data dictionary](docs/DATA_DICTIONARY.md) · [Coverage and exclusions](docs/DATA_QUALITY_REPORT.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md)

## Architecture and storage

Next.js, React and strict TypeScript render the interface and Canvas maps. FastAPI validates requests. A streaming Python importer reconciles GRID event records and ability supplements into series-partitioned Parquet. DuckDB queries selected partitions. SQLite stores scouting reports and round notes.

| Setting | Purpose |
|---|---|
| `STL_DATA_DIR` | Private GRID starter directory |
| `STRATOS_STATE` | Local Parquet partitions, audit markers and SQLite database |
| `STRATOS_HOME`, `STRATOS_SEED` | Optional managed root and original checkout for recovery |
| `API_ORIGIN` | Next.js build-time API destination, defaulting to `http://127.0.0.1:8127` |
| `STRATOS_HOSTS`, `STRATOS_READ_ONLY` | Extra allowed host names, and a mode that refuses changes. See [deployment](docs/DEPLOYMENT.md) |
| `STRATOS_MODEL`, `STRATOS_KEY` | Optional server-side settings for a compatible local service on port 11434 |

Preparation snapshots live in IndexedDB. Drawings, practice decisions and preferences use browser storage. Return with the same browser profile, hostname and port. Clearing site data can erase these items. **Save preparation** retains the report and its notes. **Save board** retains the drawing in the selected slot. Load that slot before printing an annotated report.

See [architecture](docs/ARCHITECTURE.md), [design system](docs/DESIGN_SYSTEM.md) and [JetBrains workflow](JETBRAINS.md).

## Verification

| Check | Recorded 6.0 result |
|---|---|
| Backend and frontend | 87 Python tests and 15 frontend tests passed |
| Browser workflows | 13 Playwright cases passed on synthetic data. All 13 passed on licensed data, one of them on a rerun |
| Source reconciliation | 80 findings and 10 complete series matched the original feeds |
| Independent audit | Situations, holders, positions, outcomes and habits recomputed from Parquet. See the [QA report](docs/QA_REPORT.md) |
| Backtests | 79% of Signature habits lasted. The Operator holder forecast failed and is withheld. See [validation](docs/MODEL_VALIDATION.md) |

Run `py -3.12 scripts/run.py <command>` for individual development tasks.

| Command | Purpose |
|---|---|
| `dev` | Start FastAPI and the Next.js development server |
| `generate` | Regenerate TypeScript API definitions |
| `lint`, `typecheck`, `test` | Run static checks or unit and integration tests |
| `build`, `start` | Build or launch the local production application |
| `sample` | Create the fictional league and start the application with it |
| `e2e` | Exercise a running installation in Chrome |
| `verify` | Generate types, run checks and tests, build and exercise the synthetic workflow |

[Testing guide](docs/TESTING.md) · [QA report](docs/QA_REPORT.md) · [Feature audit](docs/FEATURE_AUDIT.md) · [Performance](docs/PERFORMANCE_REPORT.md) · [Coaching benchmark](docs/COACHING_BENCHMARK.md) · [Coach guide](docs/COACH_USER_GUIDE.md) · [Validation](docs/MODEL_VALIDATION.md)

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
