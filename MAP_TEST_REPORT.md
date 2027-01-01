# STRATOS 3.1 map verification

Local release check on 2027-01-01 with Python 3.12, Next.js production and Playwright driving Chrome.

| Check | Result |
|---|---|
| Ruff, ESLint, mypy, TypeScript, production build | Passed |
| Backend unit and integration tests | 31 passed |
| Frontend unit tests | 9 passed |
| Isolated browser suite | 6 passed, including catalog decoding and forced image failure with retry |
| Registry, installed names, metadata and digests | 13 references, 26 PNGs, no discrepancies |
| Managed release verification | Passed with existing partitions |
| Existing saved report | Loaded by ID and opened a referenced historical round |

## Browser validation

The private browser run selected an eligible team and map on the dashboard for each [registry entry](MAP_COVERAGE_REPORT.md). It checked HTTP success, painted canvas content, heat and point modes, aim, zoom, drag, reset, full screen, evidence, replay and seeking. It generated a preparation, compared rounds, drew and saved an annotation, reloaded the preparation and board, compared the PDF image source to the canvas and exported A4. Visual review covered all tactical screenshots and rasterized report pages. Separate checks covered marker hover and PNG export for Abyss, Corrode and Summit. The initial Abyss hover sampled an arrow tip. Retesting on the marker itself opened the tooltip. Legacy grid annotations round-tripped in an isolated profile without rewriting storage on load.

Tactical viewports were 1920×1080, 1600×900, 1440×900, 1366×768, 1280×720, 1024×768, 768×1024 and 390×844. No horizontal overflow or unexpected HTTP or browser errors were recorded. The eight-size check covered the tactical view. The remaining workflow ran at desktop size. Four cycles of nine selections used the same team with repeated canvas checksums. Post-GC JavaScript heap ranged from 9.96 to 10.12 MB. This short check cannot establish long-session or GPU memory stability.

Use `py -3.12 scripts/run.py verify` with both app ports free. The synthetic suite runs independently of licensed inputs. The private reports in the ignored private directory contain measured tables and captures. They must remain local.

## Readiness

Ready for local historical review with reference-level calibration. [Historical geometry limitations](MAP_CALIBRATION_REPORT.md) remain. Checks do not establish approval for public deployment. Non-blocking warnings include Starlette's test-client HTTP dependency deprecation and Next.js ignoring a lockfile outside the repository.
