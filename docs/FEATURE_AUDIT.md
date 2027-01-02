# STRATOS feature assessment

## 3.0 changes

|Feature|Assessment|Boundary|
|---|---|---|
|Overview, navigation and mode switch|Implemented and verified|Rolling chart and evidence, compact grouped tools and keyboard search. Analyst expands the tools and ranking detail. Both modes share the same data.|
|Preparation and demo|Implemented and verified|Three primary choices and a reviewed filter preset. Data is computed on demand. Advanced controls remain available.|
|Exception inspection|Implemented with limitations|Shows non-hit rounds and unresolved count. No assertion that an absent event establishes player intent.|
|Whiteboard|Implemented with limitations|Freehand, arrows, lines, text, circles, zones, numbered steps, move by endpoint, undo, redo and three slots per subject-map. Browser-local only.|
|Preparation assistant|Partially implemented|Selected-pattern drills, exceptions, opening comparisons and Operator holder questions with links. The general Analyst keeps its scoped rules. No arbitrary tactical question answering.|
|Counter-strategy|Implemented with limitations|Observed cue, side, agent, comparison history and drills. No lineup simulation or outcome prediction.|
|Practice planner|Implemented with limitations|One-click task creation and filtering by subject and map. Tasks form one local queue. No independently named multi-drill sessions.|
|Presentation|Implemented with limitations|Nine keyboard-accessible section anchors for opponent preparation, with a shorter self review. Uses a full-window view.|
|Exports|Implemented with limitations|Brief and full A4 report with radar and current map capture in the full version. Long reports may vary in pagination.|
|Release monitoring|Implemented with limitations|Explicit local check. Changed revisions require review before adoption.|
|Deployment and impact|Blocked by an external dependency|Container engine, authorized hosted access, a recorded walkthrough and coach study remain outstanding.|

## STRATOS 2.0 feature assessment

## Baseline

At 461c114 the existing importer, maps, historical replay, analytics, SQLite notes and reports passed 24 backend tests, six frontend tests, a production build and an isolated Chrome workflow. The head-to-head filter answered a different question from independent opponent preparation. Retrospective patterns needed a separate later window. Browser filters were lost on refresh. The audit led to a dedicated preparation API and reusable evidence review while keeping the original workflows.

## Final assessment

Statuses refer to the Windows production build with the private managed import. See [QA](QA_REPORT.md), [definitions](../METHODOLOGY.md), [limitations](DATA_CAPABILITIES.md) and [repairs](BUG_REPORT.md).

|Feature|Assessment|What a coach can verify and what remains|
|---|---|---|
|Import and storage|Implemented and verified|Version 6 partitions, index validation, replayable observations, exclusions and independent feed checks. The upgrade reuses the verified release.|
|Historical replay|Implemented and verified|Event stepping, explicit WebSocket resume offsets and HTTP replay from evidence. Only recorded events are available.|
|Navigation and filters|Implemented with limitations|Grouped navigation, links, URL filters, presentation and smaller screens. Legacy analytics and preparation have distinct filter models.|
|Match preparation|Implemented and verified|Independent team histories, priority review, scopes, notes, local snapshots, regeneration and printing were exercised in Chrome.|
|Composition|Partially implemented|Filter the opponent by a player and agent. No full five-agent lineup constraint or automatic roster-era segmentation.|
|Tactical DNA|Implemented with limitations|Seven rates, clickable evidence, series history, comparator and team peer ranks. Player and agent selections use raw rates. No universal performance grade.|
|Predictability|Implemented with limitations|Fixed cells, cast timing, two-cast sequences, first kills and Operator holders. Chronological recurrence where eligible. Up to 80 candidates and five distinct priorities. Repetition may be intentional.|
|Counter-strategy|Implemented with limitations|Category rules, selected evidence, team comparison, trade-off and drill. Coaches must check fit, intent and effectiveness.|
|Evolution|Implemented with limitations|Earlier series or nonoverlapping event, patch or date windows, percentage-point deltas, roster, map changes and series tests. No continuous change-point detector or strength adjustment.|
|Self-scouting|Implemented with limitations|Review own patterns, outcomes and practice variations. Decisions are stored locally by pattern across windows.|
|Evidence explorer|Implemented with limitations|Shared inspector, supporting rounds and event IDs, notes, comparison, links and local summary. Some aggregate labels and older visual elements lack their own drill-down. Snapshots cite rounds in the active local import.|
|Round comparison|Implemented with limitations|One or two historical rounds, shared clock, filters, overlays and difference map. Simultaneous playback is pairwise.|
|Utility|Implemented with limitations|Joined cast origins, aim where known, timing, radius clusters and cell recurrence. Sparse and missing telemetry reduces usable locations.|
|Validated utility landings and paths|Unavailable due to missing data|No verified collisions, continuous trajectories or final placements.|
|Operator|Implemented with limitations|Separate inventory, continuity, loadout strata, first events and attributed kills. Uses freeze-end snapshots.|
|Purchases, equipped state, transfers, saves and angle classification|Unavailable due to missing data|No validated transaction, active-weapon or calibrated tactical-zone feed for these conclusions.|
|AI analyst|Partially implemented|Scoped deterministic answers, measurements, references, caveats and next steps. Limited intents. No unrestricted conversational chart generation. Local fallback works without a provider.|
|Practice and bookmarks|Implemented and verified|Finding, priority, player context, notes, evidence and four workflow states. Browser storage is private to this origin and profile.|
|PDFs|Implemented and verified|A4 briefing and full report visually inspected. Browser print settings and content length affect pagination. The brief abbreviates long notes.|
|Data status|Implemented with limitations|Coverage, ingestion, maps, competitions, type counts and exclusions. The schema lacks exact invalid-event, unknown-type and unresolved-identity counters.|
|Performance and accessibility|Implemented with limitations|Scoped queries, bounded caching, obsolete-request cancellation and lazy history. Five preparation viewport checks. No extended soak, full assistive-technology audit or concurrent-user capacity claim.|
|Production launch|Implemented and verified|Native Next.js and FastAPI on loopback. Existing SQLite contents preserved.|
|Container launch|Partially implemented|Compose configuration checked. Image build and runtime unverified on this machine.|
|Demo and submission materials|Implemented with limitations|Local walkthrough, checklist, script and submission description. Recording, public hosting, judge access and submission remain outside this local run.|
|Professional impact study|Blocked by an external dependency|Requires coach participation and a timed comparison with their normal review process.|
