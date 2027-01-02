# Stratos 4 Completion Report

## Local release scope

| Measurement | 3.2 | 4.0 |
|---|---|---|
| Main workspace buttons | 9 across three groups | 6 plus 3 shortcuts |
| Preparation after selecting filters | One generate action | One generate action |
| Historical windows | Recent series | Recent or all eligible |
| Decline screening | Rate comparisons | Opening and round losses linked to the earlier denominator |
| Forecast target families | No pick backtest | One pre-series pick per supported map |
| Board playback | Static drawings | Cumulative marks, instructions and hold time |
| Scheduling | Task list | Whole drills within a minute budget |
| Automated cases | 34 Python + 11 web + 9 browser | 36 Python + 13 web + 11 browser |

## Verification

Use `py -3.12 scripts/run.py verify` with both native ports free. This regenerates API types, checks formatting, lint, Python and TypeScript types, runs both unit suites, builds the web client and launches an isolated synthetic browser suite. A separate clean setup in a temporary workspace installed the pinned dependencies and passed both unit suites. Dependency warnings include HTTPX test client deprecation and npm maintenance notices. Next ignored an unrelated parent lockfile.

The historical check generated a private preparation, inspected the forecast and evidence, saved a task, checked the planner and rendered a PDF. Browser layout checks covered all eight requested widths for the preparation workflow. The first PDF included walkthrough controls. The print stylesheet now hides them, with a browser assertion for hidden controls and visible report content.

[Forecast evaluation](BACKTESTING_REPORT.md) uses dated series and rolling updates. An independent local check reconstructed labels using the source roster index and compared team-game counts, candidate Brier loss and log loss for both evaluation periods. Historical measurements are in the ignored private/BACKTESTING_REPORT.md. Keep its contents local. See [performance](PERFORMANCE_REPORT.md) and [limitations](KNOWN_LIMITATIONS.md).

## Execution notes

All 60 automated cases passed on the final native build. The isolated install passed its 49 Python and web cases. Both Docker services started and the API health and dashboard probes succeeded on temporary ports with an empty state volume. Docker and clean installation checks preceded the final print and summary layout edits. The native print emulation test and a visual check of both pages of the regenerated historical PDF confirmed the guide was absent. All 13 map references and 158 agent assets passed local validation. Saved report listing remained accessible.

In a final local Chrome session the dashboard took 2.96 s to reach populated cards. The first preparation took 2.64 s and cached regeneration took 0.85 s. The dashboard missed its two-second goal on this run. The synthetic guided flow recorded nine clicks and four requests versus nine clicks and three requests at baseline. No measured click reduction is claimed.

## Boundaries

This release does not certify every historical query, every browser size on every page, full accessibility, long-duration memory stability or live production readiness. The only predictive experiment is a smoothed binary pick estimate. Sparse or inferior results remain withheld. No deep model, match winner forecast, physical simulation, hosted generator or external transfer was introduced. Coach answers are deterministic and validated against the current profile. Timed plans reveal manually placed marks. Exported drill sessions are text files. The guide provides manual steps in a separate tab. It does not claim a recorded three-minute pitch, demonstrated JetBrains usage or competition approval.
