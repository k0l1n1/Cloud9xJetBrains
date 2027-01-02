# Full GRID integration

## Scope and access

STRATOS uses the [official starter](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) pinned to af2355877299e99b27e247951415e6fb5a40fc82. The importer reads the VALORANT series index. Shared metadata is filtered by title. No League of Legends feed is requested. Use requires registered, eligible participation, active permission and compliance with the [license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) and [event rules](https://cloud9.devpost.com/rules). The reviewed schedule ends judging on 3 February 2027 at 3 pm Pacific. Stop using original and derived data when access ends, including earlier revocation or withdrawal. The CLI date guard does not determine personal eligibility. Keep all inputs, reports, screenshots, logs and generated data private.

## Layout

|Directory under the managed root|Contents|
|---|---|
|starter|Verified working files for the pinned VALORANT index and referenced supplements, metadata and documentation|
|state|Per-series Parquet files and audit markers, plus coaching.sqlite|
|staging|New or repaired partitions before validation|
|checkpoints|Input hashes, processing state, validation results and running speed|
|validation|Coverage by tournament, team, map, player, agent and UTC date, plus source verification|
|logs|Private job output|
|cache and temp|Package caches, frontend build output on the configured machine, and scratch storage|
|backups|Recoverable local copies of coaching data|

Use Python 3.12, Node 24 and Git. The existing setup retains the previous database and Git checkout. For a new installation use a separate private folder and a metadata-only checkout. Never place either inside the source repository.

```powershell
$env:STRATOS_HOME='D:/STRATOS-DATA'
$env:STRATOS_SEED="$env:LOCALAPPDATA/Stratos/starter"
$env:STL_DATA_DIR="$env:STRATOS_HOME/starter"
$env:STRATOS_STATE="$env:STRATOS_HOME/state"
foreach($d in 'starter','state','temp','cache','logs','backups','validation','staging','checkpoints'){
  New-Item -ItemType Directory -Force -Path "$env:STRATOS_HOME/$d" | Out-Null
}
$env:TEMP="$env:STRATOS_HOME/temp"
$env:TMP=$env:TEMP
$env:TMPDIR=$env:TEMP
$env:PIP_CACHE_DIR="$env:STRATOS_HOME/cache/pip"
$env:npm_config_cache="$env:STRATOS_HOME/cache/npm"
py -3.12 scripts/run.py setup
```

Set STRATOS_SEED to the existing authorized Git checkout at the pinned commit. If no checkout exists, create it outside the app with the following commands. Skip them for the preconfigured machine.

```powershell
git clone --filter=blob:none --no-checkout https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git $env:STRATOS_SEED
git -C $env:STRATOS_SEED update-ref --no-deref HEAD af2355877299e99b27e247951415e6fb5a40fc82
```

Verify the revision with git rev-parse HEAD in the seed. The acquisition step reads the tree from Git, reuses local files matching the official blob IDs and downloads only missing or inconsistent objects. It checks both the per-file Git hash and the written bytes. It records SHA-256 digests for ingestion. A failed transfer restarts at file granularity, with up to five attempts, exponential backoff and bounded concurrency. The largest inputs are individual compressed series. A new official revision requires reviewing the schema, license and affected series, pinning the new revision and validating in a separate managed root.

## Run or recover

Run from the project directory in the configured shell. The normal resume command refreshes the source from STRATOS_SEED and skips verified partitions with matching output checksums. Retry uses the same safe scan. Close additional writers first.

```powershell
./.venv/Scripts/python.exe scripts/pipeline.py resume
./.venv/Scripts/python.exe scripts/pipeline.py validate
./.venv/Scripts/python.exe scripts/verify_full.py
./.venv/Scripts/python.exe scripts/stratified.py
```

For pipelining on first installation run scripts/acquire.py with the seed directory argument and scripts/pipeline.py follow in another configured shell after the index is present. The follow job periodically checks for newly completed downloads. Only use one acquisition process and one importer. If power or network access is interrupted, repeat resume. Low free disk stops work before new transfers or partitions. Free space on the data volume before retrying. A stalled machine should be allowed to recover memory. Inspect private job records under checkpoints before retrying failed IDs. The input and output digests distinguish a damaged local copy from a source anomaly. Revalidate the entire dataset after repair.

## Activation and rollback

Only switch after validating the staged data. Stop both services, copy the current coaching database with the SQLite backup API and run integrity_check. Confirm all saved round IDs exist in the new partitions. Save the previous path settings privately. When only the managed writer will update this validated root, create an empty .managed marker in the state directory for fast cache invalidation. Set STRATOS_HOME, STRATOS_SEED, STL_DATA_DIR and STRATOS_STATE in the ignored root .env for the API. Start with py -3.12 scripts/run.py start after a production build. The standalone scripts use the shell variables above. Settings shows counts, current speed, last import, status, errors and an aggregate-only download. Actions are limited to three fixed operations from loopback with an allowed Origin and custom header. For a headless first import use the CLI.

To roll back, stop services, preserve any new coach edits with another SQLite backup, and point the paths back at the retained input and state. Unset managed root variables if reverting to an unmanaged sample. Never overwrite a newer coaching file without reconciling changes. Restart and verify readiness, report history and replay.

## Maintenance

The old direct ingestion commands remain available for standalone imports and synthetic tests. Use the managed pipeline for this dataset so checkpoints stay synchronized. The new version appends supplement fields to event partitions. Avoid mixing schema generations in a single folder. Inspect [validation](DATASET_VALIDATION.md), [data quality](DATA_QUALITY_REPORT.md) and [performance](PERFORMANCE_REPORT.md) before extending coverage.
