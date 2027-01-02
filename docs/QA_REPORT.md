# STRATOS quality audit

## STRATOS 6.1 · 2 January 2027

|Check|Result|
|---|---|
|Python|91 tests passed|
|Web|17 unit tests, TypeScript, ESLint and the production build passed|
|Browser, synthetic|7 of 13 in the first run, while the PC was short of memory. The other 6 passed when repeated|
|Browser, licensed data|13 of 13 passed in one run|
|Source reconciliation|80 findings. Ten series, 542 rounds, 44,155 events and 19,420 casts matched the feeds|
|Two code paths|Past match counts equal the report’s for 160 real findings of all five kinds|
|No future data|A test removes the match and everything later, and gets the same predictions|

Loading ahead first sent unfinished date filters, which the tests caught. It now waits for the click when dates are set. Browser test steps changed to open the new tabs. The failed-service test now uses a matchup that was not loaded ahead. No coach has tested this release. Use the [coach trial](COACH_TRIAL.md).

## STRATOS 6.0 · 2 January 2027

Started at 5.0.0, commit `e813480`. Ready for local use by one coach and for a fictional-data demonstration. Public hosting, video, JetBrains evidence and entry are [outstanding](HACKATHON_COMPLIANCE.md).

### Results

|Check|Result|
|---|---|
|Python|87 tests passed, up from 43|
|Web|15 unit tests, TypeScript, ESLint and the production build passed|
|Browser, synthetic|13 of 13 passed|
|Browser, licensed data|12 of 13 passed with three suites in parallel. The edge case timed out under that load and passed alone|
|Source reconciliation|80 findings. Ten series, 542 rounds, 44,155 events and 19,420 casts matched the feeds|
|Number check|All 480 findings from three matchups use only numbers with attached counts|
|Widths|No sideways scrolling at 1920, 1536, 1440, 1280, 1024, 768, 390 and 360 pixels|
|Security|No secrets or data files in Git history. No known vulnerabilities in production web packages. Unknown hosts refused|
|Validation|See [backtests](MODEL_VALIDATION.md)|
|Performance|See [timings](PERFORMANCE_REPORT.md)|

### Independent audit

A separate AI review agent recomputed results from Parquet with its own SQL for six team profiles. It matched 60 situation counts and their averages, Operator holders, economy and possession runs, 432 position windows, site plants, lineups, 275 located habits and 127 answer counts. It was not a human review. It found these defects, all fixed with regression tests or checks.

|Severity|Defect|Fix|
|---|---|---|
|High|500 plants credited only to a team were missed, mostly changing retake and post-plant rates|Count both event types. Show unknown sites|
|High|Questions about losing first blood or facing an eco returned the opposite record|Match those forms first|
|High|Player, side, site or map in a question could be ignored|Apply it or refuse|
|High|“Past rounds favor” labels came from gaps that were often chance|Require an interval that excludes zero|
|Medium|“Without an answer” included rounds with utility elsewhere|Reworded. Casts must follow the habit. Unlocated rounds left out|
|Medium|Self-scouting answers suggested countering ourselves, and named the wrong side|Separate self-scouting advice and name the side|
|Medium|The number check trusted digits in its own text|Only counts and fixed definitions are trusted|
|Low|Self-kills, revives, even-count medians and agent-pool wording|Corrected|

Two display faults found in screenshots were also fixed. A legend covered the cards, and the situation table was cut off.

### Not checked

Docker on this PC, because its engine is not running. CI built and tested the demo image instead, and passed for commit `b12a970`. Also untested are a public host, screen readers, browsers other than Chrome, long sessions, the Odin panel and expert review of the advice.

## STRATOS 4.1

The production build, lint and type checks passed with 37 backend, 15 frontend and 12 browser cases. Chrome checks using the installed history opened supporting rounds for combinations, weapon kills and holder changes. The two views had no document overflow at 1440, 1024 or 390 pixels. Independent DuckDB queries on three team-map samples matched event-pair supports, other rounds, median gap, shooter counts, opening kills and inventory snapshots. A shared lead-round index reduces duplicated references. These checks do not validate inferred coordination or angle classifications. See [definitions](TACTICAL_INTELLIGENCE.md).

## STRATOS 4.0

See [release checks](STRATOS_4_COMPLETION_REPORT.md). Earlier reports below describe the versions named.

## STRATOS 3.2 agents

See [agent tests](AGENT_TEST_REPORT.md) for version 3.2. Historical checks below retain their original version scope.

## STRATOS 3.1 map update

See [map regression results](MAP_TEST_REPORT.md) and [calibration methods](MAP_CALIBRATION_REPORT.md) for the 3.1 release. Older test counts and missing-plan observations below describe earlier builds.

## STRATOS 3.0 · 1 January 2027

**Local coaching demonstration ready.** [Completion assessment](STRATOS_3_COMPLETION_REPORT.md) · [Defect log](BUG_REPORT.md) · [Performance](COACHING_BENCHMARK.md) · [Boundaries](KNOWN_LIMITATIONS.md).

- Verified the existing 2.0 application before edits. All 27 Python, six web and three Chrome tests passed.
- Regenerated OpenAPI bindings. Ruff, mypy, ESLint, TypeScript, Next.js production build, 28 backend tests and seven frontend tests passed. The Starlette test client warning and ignored parent lockfile remain.
- Four Chrome workflows passed against the licensed release. One isolated rerun exposed an ambiguous history selector that could click Continue before titles had loaded. The regression now targets the saved matchup by name and requires confirmation of the snapshot. See the final isolated result in the completion report.
- Inspected the 20 routed views in desktop screenshots. At 1920×1080, 1600×900, 1440×900, 1366×768, 1280×720, 1024×768, 768×1024 and 390×844 the final sample showed no horizontal document overflow. The desktop axe pass emitted no violations on the sampled states after contrast and naming corrections. These are automated samples, not WCAG certification.
- In the first navigation sweep the map could draw after unmount and one replay read encountered a proxy hang-up. A repeat sweep with the canvas guard and bounded read retry produced no page error or failed HTTP response. A mocked 502 succeeded on its second read. The preparation failure test still checks a user-visible failed POST and manual retry.
- Independent SQL checked the five finding families, hit and exception membership across 80 reference findings. Independent source checks reconciled ten series including all their maps, 542 rounds, 5,420 player snapshots, 44,155 events, 19,420 casts and 84 Operator observations. Ten previously saved references and replay seek passed. The managed release check returned the installed revision with 857 indexed and zero new series.
- A private persistent profile retained a preparation note, saved drawing and task after restarting services. Verified rendered A4 brief, full report, annotated report and long and empty note layouts. No apparent clipping. A brief with long notes abbreviates them. The full long-note case expanded to three pages.
- Docker Compose configuration passed. The Docker Desktop Linux engine pipe was unavailable. No image build or container launch. No new clean installation, paid model, external deployment, user study, destructive storage fault injection or sustained load test.
- No new P0 or P1 remains reproduced in the tested path. All prior entries below describe earlier builds.

## 1 January 2027 · STRATOS 2.0

**Ready for a local, single-coach demonstration with the authorized import.** Public judge access, recording and submission remain outstanding. No unresolved P0 or P1 was reproduced in these scenarios. The [defect log](BUG_REPORT.md) records causes and repairs. The [feature audit](FEATURE_AUDIT.md) identifies incomplete work, the [checklist](QUALITY_CHECKLIST.md) tracks release work and the [performance report](PERFORMANCE_REPORT.md) documents the benchmark.

### Checks performed

|Area|Result|
|---|---|
|Baseline and installation|Reviewed the repository, current managed import, source rules and schemas. Baseline passed 24 Python and six web tests. Installed locked Python dependencies into an isolated environment and ran npm ci on a clean frontend copy. Existing workspace dependencies ran the production build.|
|Final automated verification|OpenAPI generation, Ruff checks and format, ESLint, mypy across 22 files, TypeScript, 27 pytest tests, six Vitest tests and the Next.js 16.5.3 production build passed. The independent clean Python environment also passed 27 tests. Three preparation tests ran through the PyCharm helper.|
|Browser integration|All three Playwright workflows passed on isolated synthetic inputs in 20.2 s and on the private release in 37.5 s. Tested invalid teams, empty dates, error recovery, keyboard radar selection, review, replay handoff, pair comparison, saving, notes, exports, practice state and legacy workflow. The preparation spec rejected unexpected console errors, page errors and HTTP errors. The edge spec intentionally intercepted one request with HTTP 503.|
|Layout and accessibility|Checked production preparation at 1920×1080, 1440×900, 1366×768, 1024×768 and 390×844. No document overflow or axe violations in that view at these sizes. Inspected desktop and mobile screenshots. No complete screen-reader or cross-browser certification.|
|PDF|Rendered both A4 print layouts in Chrome and inspected each page as an image. The example yielded one page for the executive briefing and two pages for the full report. No apparent clipping or split priority card. Longer text and other printer settings can paginate differently.|
|Storage and restart|Restarted both services. The catalog, preparation and deep-link routes responded. The original SQLite document matched the backup and both integrity checks returned ok. Reopened prior report evidence and verified ten references and a final seek. Separately migrated a version-one IndexedDB snapshot and recovered its note.|
|Independent preparation checks|For ten selected series, checked disjoint periods, scoped cast totals, eligibility and later support. Independent SQL matched the supporting round and event sets for all 80 displayed findings across five families. Inventory evidence uses round keys. The source decoder reconciled 542 rounds across all maps of those series, 5,420 player snapshots, 44,155 events, 19,420 casts and 84 Operator observations. The wider sample includes games outside the demonstration map.|
|Other analytical checks|The extended metrics script passed on both weapons, player, opponent and date selections and 12 assistant references. The real preparation cohort returned 88 comparison teams on each of seven axes. Sampled verification does not validate every possible scope.|
|Configuration and distribution|Compose configuration validated. Native production services were tested. The Docker Desktop Linux engine pipe was unavailable and image storage remains on the constrained system volume. Container build and launch remain unverified. Reviewed tracked changes, untracked filenames and staging. Targeted filename and credential scans found no matching feed, private database, key or token. No dataset or export staged.|

### Boundaries and follow-up

The importer accepts games from 815 of 857 indexed series. Missing coordinates are excluded from spatial support. Cast observations describe an interpolated origin. No calibrated placement, purchase, save or angle classification is available. The reference ten-series split has only three later series, too few for the adjusted replication test. Treat the findings as exploratory. The [methods](../METHODOLOGY.md) define uncertainty, denominators and comparisons. No measured advantage or hours saved is claimed.

The test client warns about the future Starlette HTTP client transition. Next.js ignored a parent lockfile outside the repository. Dependency installation emitted deprecation warnings. These did not fail verification. No provider-backed LLM, long-running memory soak, Docker runtime, public deployment or professional coach study was verified. Browser storage is origin-specific. A browser reset can erase preparations and practice items.

The following entries document earlier releases and remain historical evidence.

## 31 December 2026 · Managed GRID import · v6

**Ready for local, single-coach use within the authorized period.** Every indexed series has a disposition. Independent SQL and live browser checks passed on the activated database. No unresolved P0 or P1 surfaced in this run. The result is limited to the tested installation and scenarios. See [counts and exclusions](DATA_QUALITY_REPORT.md), [validation](DATASET_VALIDATION.md), [performance](PERFORMANCE_REPORT.md) and [recovery](FULL_DATASET_INTEGRATION.md).

|Severity|Finding and root cause|Repair and evidence|
|---|---|---|
|P0|Moving the Next.js output to D broke runtime resolution because dependencies remained on C.|Linked the private cache's dependency path to the installed frontend packages. Rebuilt, launched the production services and completed the isolated and real workflows. The junctions are workstation configuration.|
|P1|The standalone importer lacked an index-wide record of file integrity, interruptions and recovery.|Added pinned acquisition, per-series verification, checkpoints, staging and retry. A deliberately damaged disposable Parquet copy failed validation. Its retry and subsequent validation passed.|
|P1|A missing file could still be counted as verified from an old checkpoint.|Status now checks required files, revision and importer version. A synthetic missing-feed regression verifies the remaining count and warning.|
|P1|The earlier reconciliation checker assumed every freeze player occupied an active roster slot.|Three samples contained inactive slots. The checker now requires their absence from active observations. All affected cases passed on rerun.|
|P1|The old schema omitted available cast motion and charge details. Aggregate series wins and agent picks lacked separate denominators.|Retained the extra fields and checked them against supplements. Added conservative complete-series and selected-map metrics with separate SQL comparisons.|
|P2|Full histories caused large reads and slow filters. Searching long lists was cumbersome.|Read only required fields, retain opposing kills, filter unrelated casts, compress responses and bound search results. Repeated both SQL and Chrome tests after optimization.|
|P2|Reports lacked explicit competition scope.|New reports and referenced answers include selection context. Verified generated reports and historical evidence links separately.|
|P3|A new player check initially treated weapon-specific round kills as all kills.|Asserted the selected weapon per round and separately verified the entire player weapon distribution.|

### Executed checks

- Production build, generated OpenAPI types, strict TypeScript, ESLint, Ruff lint and format, mypy and pip consistency passed. Pytest passed 24 tests. Vitest passed 6. Starlette's test client warned about its current HTTP client dependency.
- Checked all 857 manifests, 815 accepted partitions and 42 exclusions. All 82 historical imports matched the original columns and audit summaries. The release pass checked all 3,125,073 replay IDs and all 1,322,283 cast outcomes.
- The separate raw decoder covered 49 series across all 38 represented parent events and 13 maps. It checked 2,169 rounds, 21,690 active inventories, 52 inactive slots, 166,383 replay events and 70,173 casts. No unresolved sample mismatches.
- Independent SQL compared six teams covering 5,851 team-rounds for each of two weapons. Checked two player selections per team, opponent filters, latest versus earlier maps, cluster support and all 12 sampled assistant references. Production WebSocket reconnections at three offsets matched HTTP evidence.
- Both the isolated synthetic Chrome workflow and the full production workflow passed. Repeated the production workflow after optimizing reads. Covered search, filters, dashboards, comparisons, utility, replay, weapon changes, analyst, report generation, printing, removal of the test report, Settings, status and summary export. All ten original saved links reopened with their report filters and correct final seek positions. The migrated SQLite document matched its backup.
- Chrome checks of twelve sections at 320, 390, 820 and 1,440 pixels found no horizontal overflow or automated axe violations. Desktop and mobile workflow assertions passed through 1,920 pixels. No console errors were captured. Five navigation loops did not show accumulating listeners or DOM nodes. This does not certify accessibility or long-term memory behavior.
- Compose configuration passed. Docker's local disk is on the constrained system volume. Container image builds and container startup remain unverified. The tested deployment is native Windows. A fresh isolated installation of the full managed root, optional model service and remote CI were not exercised in this pass. Live management writes were tested through the local pipeline and synthetic route checks, without deliberately damaging active files.
- Local status and exports contain sensitive aggregates. Keep management and evidence on loopback. The live production run used deterministic answers with no external AI uploads. No external deployment, push or submission was performed.

### Residual limitations

Cold filters and concurrent workloads vary. One concurrent browser run missed the dashboard target. Reference art is not patch-specific, three map names use plain coordinates, and three projected casts fall outside image bounds. Eligibility and interpolation exclusions must accompany interpretation. Additional rights review is required before sharing. The earlier audit below describes its original scope only.

## Historical 82-series audit

31 December 2026 • Windows • baseline d7875e4 • importer v5

**Local coaching pilot passes with limitations.** The tested build can ingest the selected feeds, calculate scouting metrics, open evidence, replay historical rounds and generate local reports. No unresolved P0 or P1 was observed in the tested scope. Container startup, public deployment and the entire GRID index remain unverified.

## What changed

P0 means the application cannot function. P1 covers incorrect analysis and broken core features. P2 covers significant usability, performance or operational problems. P3 covers minor presentation and maintenance issues. The findings below distinguish failures in real data from cases reproduced with deliberately altered test inputs.

|ID|Level|Root cause and effect|Repair and verification|
|---|---|---|---|
|01|P1|The replay allowlist omitted team-attributed spike actions. The original partitions lost 56 plants and 10 explosions.|Kept team completion events, identified team actors by event family, advanced the importer version and rebuilt the 82 partitions. The source comparison and a reversal test verified the repair.|
|02|P1|Partial lists indexed only their original IDs. A second patch to a newly appended entity could produce a duplicate. Null inventory objects or quantities could stop ingestion.|Index new IDs immediately and classify malformed inventory as unknown. Tested repeated IDs, nulls and a partial freeze update.|
|03|P1|An event ID with the correct player, game and time could inherit the wrong ability's origin if the supplement disagreed on ability.|Reject conflicting ability IDs as mismatches. Tested a conflicting supplement. Independently checked accepted casts against the original supplements.|
|04|P1|Held-weapon patterns included uncovered rounds in their denominator although the possession cards excluded them.|Give holder patterns a covered-round pool. The missing-inventory regression produced three eligible rounds out of four and excluded the missing round from both possession outcomes.|
|05|P1|The UI described a median but the code selected the upper middle value for even samples. Removing empty rolling windows could also compare the wrong five-map intervals.|Average the two middle totals and retain null trend positions for change calculations. Tested an 8,250 split and a two-window gap.|
|06|P1|Distinct counts alone accepted extra duplicate rows. A rejected reimport could leave stale files, and the newest marker alone missed deletion of older partitions.|Check physical counts, orphan relationships, roster sizes and chronology. Withdraw the marker during replacement, remove obsolete tables and fingerprint all markers. Tested duplicate injection, rejected replacement and removal of an older marker. Imports still require stopped readers.|
|07|P1|Evidence from a comparison or analyst response could open with unrelated global filters. Missing imported games could silently disappear from a saved evidence list.|Carry the originating filters into replay, reset conflicting bookmark scope and label missing references. Checked all ten saved-report links in Chrome and 12 analyst references against replay events. The exact comparison-to-replay path received code review and type checks.|
|08|P1|Time alone revealed freeze-end weapons while stepping through earlier events sharing the timestamp. Slider rounding also skipped some millisecond endpoints.|Gate inventory on the freeze event in the replay prefix, use millisecond steps and count prior winners by round number. Tested equal-time events, death and revival, seek to end and restart.|
|09|P1|The assistant could infer a generic pattern for a named skill, ignore a later phase or attribute the selected team's numbers to another named team.|Route recognized skills to utility, parse phase names and flag conflicting known team names. Tested a wrong-team question, late utility, injected model output and real cluster membership. Unrecognized free text remains a limitation.|
|10|P2|WebSocket relative sleeps accumulated send delays and left disconnected sessions asleep. Offsets past the end appeared successful. Arbitrary browser origins could open the local stream.|Anchor scheduling to the first timestamp, watch disconnects during waits, reject invalid offsets and restrict browser origins. Tested interrupted and resumed delivery, invalid origin, invalid offset and three offsets on a real round.|
|11|P2|The history view exposed only the first 50 reports. Corrupt local filters could throw or leave the UI stuck. Date comparisons could issue inverted ranges.|Added history pagination, storage error handling, filter reset and empty-period handling. Tested damaged and restored presets in mobile Chrome. The over-50 history case and date boundaries received code review and static checks only.|
|12|P2|The settings control showed initials unrelated to its accessible name. Header content lacked a landmark and dialogs had no accessible name.|Use a settings icon, banner landmark and named dialogs. Keyboard search, dismissal and mobile navigation passed. No automated violations in the follow-up route scan.|
|13|P2|Raw and derived files were ignored in Git but the Docker context could still contain private PDFs, nested environment files, audit markers or keys.|Expanded Docker exclusions and Git ignore patterns. Checked repository paths and ignore behavior. No completed image was available for layer inspection.|
|14|P2|Repeated spatial scans recalculated earlier clusters for every candidate. The dashboard searched the games array per point and constructed unused response models past the point limit.|Reuse the earlier clusters within each group, use indexed map membership and stop allocating point models past the clipping sentinel. SQL totals and browser checks passed. No isolated speedup is claimed.|
|15|P3|The generated fixture shared one mutable full-game object across rounds. Editing one round for the median test altered the others.|Deep-copy each full observation before mutation. The previously failing test and isolated browser workflow passed.|

## Independent evidence

- [Source checker](../scripts/source_check.py) reads the original compressed series and supplements separately from the production parser. The rebuild ran its check for each local series. It checked the accepted round IDs against original winners, freeze snapshots, event identities, order-independent membership, times, weapon deltas and interpolated cast vectors. It found no remaining differences in those fields. The accepted round set comes from the import. This check cannot independently certify the completeness of rejected games.
- Rebuilt **82 series, 206 maps and 4,343 rounds**. The new partitions contained all prior rows plus exactly 66 team events. There were 356,560 distinct replay IDs, 43,430 player snapshots and 1,162 player-round Operator holdings. That last count can include two players in the same team round.
- All 156,832 accepted ability events were checked. Of those, 155,869 had usable origins and aim, 444 were unmatched, 482 exceeded the sample gap and 37 lacked a later observation. These exceptions remain unlocated. No landing position is inferred.
- Feed order contained 491 backward timestamp transitions. No retained timestamp fell outside its round. Playback orders by timestamp, envelope sequence and ordinal. Reversal, partial update, duplicate, session restart and missing supplement cases also have generated test coverage.
- [Independent SQL](../scripts/metrics_check.py) compared each round and metric evidence set for Cloud9 (943 rounds) and Sentinels (1,520 rounds), separately for Operator and Odin. The compared outcomes, side splits, possession, opening duels, trades, cast counts and corresponding rates agreed. The same rounds were evaluated twice for the two weapons.
- The selected Lotus defense case produced 132 Shear casts in 129 of 137 eligible rounds. The leading spatial cluster had 64 distinct supporting rounds. All 12 analyst links sampled the correct player, ability and member event. These are observed frequencies.
- Coordinate checks covered 39,280 freeze observations within the calibrated image boundaries and 4,150 on labeled fallback plots. Separate tests covered Lotus reference points and equal-distance fallback scaling. Bounding-box agreement alone cannot verify wall geometry or every patch.
- SQLite integrity returned OK. All ten existing saved references resolved. Chrome reopened each with the intended team, map and round, reached the final event count and restarted at the first event. QA reports were removed after the workflow. The existing saved brief was retained.

## Execution record

|Area|Observed result|
|---|---|
|Clean installation|Separate archive on D drive, fresh Python environment and npm ci. Pinned dependencies installed. pip check passed. npm reported zero known vulnerabilities during installation. Updated sources and tests ran in that environment. A fresh isolated import validated two games, 49 rounds and 4,313 events.|
|Build and contracts|OpenAPI generation produced no tracked type drift. Ruff checks and formatting, strict mypy, ESLint, TypeScript and Next.js 16.5.3 webpack production build passed. The unrelated parent lockfile warning was visible.|
|Regression suites|20 pytest and 6 Vitest cases passed. The full verification run initially included 17 backend cases. The three added cases and corrected fixture were rerun in both environments. The isolated browser test passed again after the fixture change.|
|API and replay|Production readiness returned true. Unknown team and round returned 404. Bad pagination returned 422. HTTP evidence and replay agreed. A native socket client reconnected at explicit offsets. Browser playback uses HTTP checkpoints and has no automatic WebSocket reconnect loop.|
|Browser|Final Playwright workflows passed on the generated fixture in 10.9 s and licensed data in 18.4 s. Exercised filters, navigation, map controls, playback, comparison, assistant, report save, print, PDF creation and deletion, presets, search and responsive views. No page exceptions, console errors or HTTP error responses in the monitored workflows. The OS print dialog was not tested.|
|Responsive and accessibility|The 12 routes showed no horizontal document overflow at 320, 390, 820 and 1,440 px. The workflow also exercised 1,366 and 1,920 px. Reviewed the mobile screenshot. axe-core 4.14.1 scanned the desktop route states before and after fixes. No screen reader or exhaustive keyboard audit was performed.|
|Memory|Five cycles through dashboard, tactical map, utility, replay and dashboard, with garbage collection between samples. One document remained. JS heap ranged from 15.62 to 16.10 MB and ended at 15.86 MB. Listener count ranged from 397 to 459. No sustained growth was demonstrated in this short run. Long sessions and GPU memory remain unverified.|
|Speed|Warm dashboard cards took 2.37 s in the saved-report check, 3.10 s in the last real workflow and 4.12 s under concurrent analysis. Ten cached loopback reads of 5,196,054 bytes took 57.53 ms median and 91.46 ms maximum. These do not include service startup. Large responses and cold selections remain performance risks.|
|Configuration and data boundaries|Loopback services, external input/state directories, server-only model credentials and an isolated test state were inspected. Tracked files and staged paths were checked for records and common secret formats. No credential or private dataset was identified by these checks. No submission, push or deployment occurred.|

## Remaining issues and release decision

- **P2 · Docker verification blocked.** Compose configuration passed. Docker Desktop initially failed, then recovered and began pulling layers. The build was stopped at about 0.7 GB free on the system volume hosting Docker storage. Build and start both images with adequate space before claiming container support. Remote CI has not run.
- **P2 · Deployment boundary.** Single-user loopback only. There is no authentication or multi-user isolation. Keep reports, feeds, screenshots, logs and databases private. The [GRID license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) restricts access, project use, redistribution and duration. Entrant eligibility, tool retention settings and third-party asset permissions require separate confirmation. This is a technical review.
- **P2 · Coverage and performance.** The other 775 indexed series were outside the available sample. Five rollbacks and a map with a scoreless round remain excluded. No claim is made about missing telemetry, actual purchases, transfers, saves, active hand or continuous trajectories. The 30,000-point display cap can omit plotted evidence on broad selections. Narrow the selection before spatial interpretation. Response time sometimes exceeded three seconds.
- **P3 · Compatibility and test depth.** npm flagged deprecated ESLint and openapi-typescript versions, and Starlette warned about the httpx test client. No dependency upgrade was needed to run the pinned build. No live optional model, multi-browser certification, full fault injection, endurance run or remote CI execution was performed. Numeric responses in the tested assistant were generated by server code.

Use [TESTING.md](TESTING.md) to reproduce the checks. The source comparison requires the licensed local files. Do not run the isolated workflow on occupied application ports. The evidence supports private local use for the verified sample only.
