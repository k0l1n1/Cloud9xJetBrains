# Upgrade defect log

## STRATOS 4.0

P2 — The walkthrough sat outside the preparation container and appeared in print. A dedicated print selector and browser regression check now separate the guide and report.

P1 — The preparation analyst previously selected the first holder when describing a leader. It now orders by freeze holdings. P2 — The coach label regression was caught by the browser test. Analyst navigation preserves original names.

## STRATOS 3.2 agents

P1 — Filtering by agent could condition the pick-rate denominator on that same agent. Pick eligibility now precedes agent and ability selection. A nullable SQL aggregate returned null for abilities without a located cast. A filtered count now reports zero located casts while retaining every recorded use.

P2 — The 08.09 portrait allowlist excluded later agents. The new UUID registry provides local portraits, transparent role and skill icons, fallbacks and diagnostics.

P2 — Expanding agent details on a narrow screen left the text in a compressed table cell. The mobile layout now spans the screen width and labels each status field. The browser test checks expanded width and overflow.

## STRATOS 3.1 map update

P1 — The 08.09 catalog predates three standard maps. Missing registry entries and a preparation allowlist forced coordinate fallback. The shared registry now drives all three views. P1 — A grid drawing could move when the projection changed. Load now converts legacy grid marks through world coordinates. P2 — Unbounded bitmap caching, stale board state and cropping were addressed with a bounded cache, keyed board instances and a fitted square. See [verification](MAP_TEST_REPORT.md).

This log covers the changes from 461c114. See [QA history](QA_REPORT.md) for prior import, replay, report and security repairs.

|Severity|Root cause and risk|Repair and regression evidence|
|---|---|---|
|P1|A head-to-head constraint discards opponent games against other teams and can leave a coach with little evidence.|Preparation samples each history independently. The private checker derives the opponent's ten matching series from the catalog and compares selected rounds with SQL. The existing scouting filter retains its original purpose.|
|P1|Full-window pattern selection would let later outcomes influence a retrospective finding presented as validated.|Separate later series from discovery hit counts and scoring. Show the pooled denominator, earlier and later support separately. A synthetic zero-repeat case and independent cell checks exercise the distinction. Sparse cases remain exploratory.|
|P1|DuckDB rejected averages of boolean expressions in peer aggregation. Counting all team series could also admit sparse inventory or duel evidence.|Cast flags to integers, require at least three eligible series per metric and suppress thin populations. Tested tied ranks, inadequate samples, the synthetic API and real Chrome peer mode.|
|P1|Merging a saved scope into an active comparison could retain earlier dates omitted by the saved snapshot. URL validation also omitted these optional keys.|Restore from defaults and the selected snapshot. Add both date keys to the validated filter schema. Chrome checks reload with local filter storage removed and reopening under a different date range.|
|P2|Component-only filter state disappeared on navigation or refresh. Old responses could display after a changed scope.|Store compatible URL state, abort obsolete requests and clear the stale report. Chrome exercised empty scope, reload, injected service failure and successful retry.|
|P2|Supporting rounds were difficult to compare without leaving the chart and losing visual context.|Add the inspector to legacy and preparation evidence. Chrome exercised keyboard selection, two canvases, signed differences, synchronized overlays and a replay jump.|
|P2|IndexedDB history read every serialized preparation for the selector. Memory and work grew with all stored report bodies.|Index titles and IDs, open a key cursor and fetch one report on selection. The regression rejects bulk report reads. A disposable Chrome profile migrated a version-one snapshot and recovered its notes.|
|P2|Dismissed patterns could continue to lead the executive queue and printable priorities.|Apply the decision before choosing the distinct top five for screen and print. Checked replacement of the first priority in a disposable browser.|
|P3|The test runner matched the Next.js route announcer as well as the intended error.|Scope the exact error assertion to main content. Re-ran all three workflows with synthetic and licensed inputs.|

No outstanding P0 or P1 was reproduced on the tested release path. The [feature matrix](FEATURE_AUDIT.md) records partial features and evidence boundaries. No claim of exhaustive defect coverage.

## 3.0 follow-up

|Severity|Cause|Change and check|
|---|---|---|
|P1|Incomplete position candidates could be mistaken for spatial counterexamples.|Remove unresolved non-hits, keep hits and known non-hits separate, and test with deliberately missing observations.|
|P1|The frontend could accept requests during catalog warm-up, leading to a refused proxy connection.|The native startup script waits for API health before launching Next. Verified successful probe in startup log.|
|P2|A stale browser canvas ref could be cleared between image loading and a deferred draw.|Guard the renderer on both disposal and attached canvas. Exercise rapid transitions and resize.|
|P2|An idle gateway connection could close on the next evidence GET.|Retry one idempotent read on a non-JSON proxy 500 or gateway 502–504. A Playwright test interrupts the first read and verifies the second resolves.|
|P2|A saved task could overwrite defaults during planning. TypeScript rejected the duplicate object properties.|Choose saved notes and review fields explicitly and set the requested status. Rechecked strict types and planner persistence.|
|P3|A narrow cursor badge wrapped onto the evidence action. A pressed layer had insufficient contrast and visible labels diverged from accessible names.|Keep the cursor date together, restore foreground contrast and expose visible search and chart text.|

A P3 race affected the studio test. Recent preparations initially contained only navigation links. The test now waits for the correct named saved entry and asserts the loaded snapshot message. Both suites passed on rerun.
