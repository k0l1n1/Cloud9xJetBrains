# Validating a full local import

Start from [the managed shell](FULL_DATASET_INTEGRATION.md). Keep validation output on the private volume. Shut down other writers. The retained sample path below applies to the configured workstation. For a different retained sample, set STRATOS_BASELINE accordingly. An empty variable skips baseline comparison and does not establish compatibility.

```powershell
$env:STRATOS_BASELINE="$env:LOCALAPPDATA/Stratos/state"
./.venv/Scripts/python.exe scripts/verify_full.py
./.venv/Scripts/python.exe scripts/stratified.py
```

- Each import checks the input hashes, session, map score, winner, round numbering, boundaries, ten roster members, team sizes and local keys. The validation command in Settings checks file hashes and partition integrity. After a validation failure, repair with retry and repeat the independent checks.
- The release script compares index and audit IDs, manifest revision, source and output hashes, official game dispositions and winners. It checks event actors, opposing victims, timestamp bounds, elapsed times, cast flags, roster counts and event uniqueness across partitions. It uses 18-series batches and partitions temporary event IDs into 16 buckets for exact counting.
- The baseline check compares audit summaries and all original Parquet columns with SQL multiset subtraction. It omits only newly added supplement fields on the new side. Matching cardinality, key counts and zero differences are required. A historical record must keep its original round ID.
- The supplement pass rereads original observations and checks identity, timestamp, quality, charges, slot and available three-dimensional motion against normalized casts. Each coverage dimension must sum to the same cast total. A lookup failure is kept as an unmatched cast. A conflicting match fails verification.
- The independent feed decoder samples tournaments and map names, tracks sessions, reconstructs accepted rounds, applies explicit corrections, checks every sampled event and freeze inventory, and rejects inactive roster slots. Use `--retry` only to repeat failed checks against unchanged partitions. Recompute all samples after changing the parser.
- Private artifacts under validation include summary.json, source.json, decisions.json and coverage.json. No raw records or validation files belong in Git.

After activating the validated dataset and starting the production services, use the following in a separate configured shell.

```powershell
./.venv/Scripts/python.exe scripts/metrics_check.py --extended
./.venv/Scripts/python.exe scripts/benchmark.py
$env:STRATOS_FULL='1'
py -3.12 scripts/run.py e2e
Remove-Item Env:STRATOS_FULL
```

The independent SQL checks target series and map results, side splits, opening outcomes, trade rates, ability frequencies, time bands, weapon attribution, inventories, loadout totals and consecutive holders. Additional checks compare player and opponent filters, latest-map and earlier trends, and one utility cluster's event membership, center and assistant references. These are sampled analytical checks. They do not independently reproduce every possible query.

See [quality](DATA_QUALITY_REPORT.md), [performance](PERFORMANCE_REPORT.md) and [QA](QA_REPORT.md) for run results and scope.
