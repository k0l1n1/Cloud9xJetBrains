# Local data setup

Read the [starter README](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) and [license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) before accessing data. Use is restricted to eligible participants during the hackathon including judging, solely for this project. Do not use commercially, re-host or redistribute any records or derived datasets. Stop using them when the license ends. Respect required training and retention opt-outs for approved AI tools. STRATOS sends no match data to hosted models.

## Managed installation

Follow [the managed workflow](FULL_DATASET_INTEGRATION.md) on the data drive. Use its resume command for repairs. Never write older sample partitions into the managed state directory. Keep the seed checkout and original coaching backup until all retained references have been checked.

## Separate standalone sample

After setup, run from the project root with Python 3.12. On Windows replace python with py -3.12.

```sh
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter ../stl-hackathon-2026-grid-starter
git -C ../stl-hackathon-2026-grid-starter sparse-checkout set val meta val-ability-supplements
python scripts/run.py ingest inspect --series 2748746
python scripts/run.py ingest import --series 2748746 2775984 2819690 2843062
python scripts/run.py ingest validate
python scripts/run.py ingest status
```

A root .env overrides the default file paths. Set STL_DATA_DIR to the external folder containing val/series.csv, meta/games.csv, meta/rosters.csv, the indexed event files and the optional ability supplements. STRATOS_STATE defaults to ~/.stratos. It contains private per-series partitions, audit files and coaching.sqlite. Keep it outside the repository. Always use a separate state directory for test data.

With a limited checkout use `python scripts/run.py ingest import --available`. With the entire checkout use `python scripts/run.py ingest import --all`. The latter reads roughly 160 GB of uncompressed event content incrementally. It does not write the decompressed feed. The demo batch used the index rows whose teams match Cloud9, Sentinels, G2 Esports or NRG, including Cloud9 GC. Refresh imports under Settings after the CLI finishes. The CLI is also directly available as python -m app.ingestion from apps/api.

A missing supplement leaves the ability event visible with unknown origin. Invalid sessions, incomplete maps and score mismatches are omitted. If a file is damaged, replace it from the licensed source and rerun the same command. SHA-256 of input files, game metadata and importer version controls skipping. A failed import does not publish a fresh audit marker. Stop readers before updating partitions. Use one importer at a time. An identical rerun resumes at series boundaries.

Before publishing check git status and git diff --cached --name-only. Never stage .env, original metadata, traces, test artifacts, databases, exports or any private reports. The source distribution should contain only code, test generators, permitted public assets and documentation.
