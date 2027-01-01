# STRATOS 3.2 verification

## Asset comparison

| Metric | Before upgrade | After upgrade |
|---|---:|---:|
| Agents with local portraits | 24 | 30 |
| Portraits missing across the same 30 reference identities | 6 | 0 |
| Missing active ability images across those identities | 120 | 0 |
| Verified active slot images | 0 | 120 |
| Local ability icons including historical and passive | 0 | 124 |
| Local role icons | 0 | 4 |
| Failed direct portrait checks for the six priority names | 5 | 0 |
| Agent artwork on disk | 19,744,865 bytes | 1,384,338 bytes |
| Automated suite | No comparable baseline run | 34 Python, 11 web unit, 9 browser tests passed |

Direct URL checks and screen rendering are different. The previous UI used initials for missing catalog entries. The five unavailable URLs returned 404 on direct probes. KAY/O already had a file. The sixth additional portrait belongs to a reference character outside that priority check. Storage compares runtime PNG files only. It excludes Git history, build caches, dependencies, metadata, local audit outputs and source downloads.

## Reproducible checks

Run from the repository root with the project environment installed and the application ports free for the synthetic suite.

```powershell
py -3.12 scripts/run.py verify
.venv/Scripts/python scripts/sync_agent_assets.py --validate --installed
.venv/Scripts/python scripts/sync_map_assets.py --check --installed
py -3.12 scripts/run.py ingest validate
```

- Passed OpenAPI generation, Ruff checks and format, ESLint, mypy, TypeScript and production build. The test client emitted an HTTPX deprecation warning. Next ignored an unrelated parent lockfile.
- Python tests covered identity resolution, aliases, historical slot changes, unknowns, health counts, filter denominators, ingestion and evidence.
- Web tests covered the reference registry and complete, deduplicated compositions. Browser tests included image decoding, role and token selection, reload, portrait failure, map fallback, preparation and report graphics.
- All 158 registered agent files and 13 map references passed validation. Checked official metadata against a separately held catalog. A selective restoration reproduced the expected asset digest.
- The installed data validator completed in place. The application started in production mode and served health, report and reference queries. No GRID download or database reset was required.

## Historical checks kept private

For each represented agent, a Chrome session opened a team and map with recorded evidence, filtered the composition by role, inspected utility and ability points, opened replay, generated a preparation, compared evidence, saved and reloaded the preparation in an isolated browser context and rendered a PDF. The run checked report image decoding. First-page contact sheets and utility before/after screenshots were inspected visually.

The utility layout was checked at 1920×1080, 1600×900, 1440×900, 1366×768, 1280×720, 1024×768, 768×1024 and 390×844. Other workflows ran at representative sizes. Ten switching cycles exercised nine successive selections each, checking the map, team, portrait, ability options, repeated visible evidence and browser errors. Collected JS heap changed from about 8.87 to 9.36 MB. This short test cannot exclude a slow leak.

See [public coverage](AGENT_COVERAGE_REPORT.md), [ability matching](ABILITY_MAPPING_REPORT.md) and [method](AGENT_ANALYTICS_VALIDATION.md). The local audit contains private/AGENT_TEST_REPORT.md for the measured agent table, private/AGENT_COVERAGE_REPORT.md for series, games and rounds, private/LINEUPS.md for compositions and player selections and private/ABILITY_MAPPING_REPORT.md for observed identifiers and slots. Those files are excluded from publication.

## Limits

Seven passive entries lack a dedicated source icon. Partial origins do not imply missing casts. The app does not infer landing points or utility effectiveness. A catalog record alone never establishes match evidence. Suitable for local historical review subject to the dataset terms. No public deployment approval or exhaustive patch-by-patch validation is implied.
