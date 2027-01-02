# Coaching methodology

## Signature habits

A raw rate mostly measures the agent, not the team. The report therefore asks how a team differs from others.

1. **Same conditions.** Take every other team’s most recent N series under the same map, side, agent, date, event and patch filters. Player and agent filters apply to the scouted team only.
2. **Same pattern.** For each team with at least 12 rounds on that agent and side, divide rounds showing the pattern by all such rounds. Average the teams equally, so one busy team cannot set the baseline. Fewer than four teams gives no comparison.
3. **One radius for everyone.** Find a repeated spot from earlier rounds, then count casts within 5 m of its center. The scouted team and every other team use the same circle. Neighboring spots that overlap are merged.
4. **Shrink small samples.** With h hits in n earlier rounds and an average p, the gap is (h + 20p) / (n + 20) − p.
5. **Label.** *Signature* needs a gap of 20 points and a higher rate than 75% of teams. *Lean* needs 10 points and 60%. Everything else is normal for the agent and stays out of the opening cards.
6. **Check the latest third.** Ranking and labels use earlier series only. With ten or more later rounds, a habit held up if its later rate is still 10 points above average. Otherwise it faded. Faded habits leave the cards. Because this check selects what is shown, read it as “seen in both periods”, not as an independent test.

Rank by gap × supporting series × recency × completeness, with small editorial weights that favor positions, placed utility and recon. Without a comparison, the older repetition score applies at a quarter weight.

**Our option** names an ability from our own history on the opposite side of the same map, used in at least half of ten or more rounds. It shows the team is used to casting it. It does not prove the response works. Response wording is a fixed set of coaching rules by ability type and side.

**Limits.** Other teams include every tier in the import. Patches, rosters and opponents differ, and round length affects late timings. Many patterns are screened, so some gaps will be chance. Positions show where the caster stood, never where the ability landed.

## Evidence labels

The label joins the gap, the sample and the recent check. “Supported” needs a Signature gap, three earlier series and 30 earlier rounds. “Recently supported” also stayed above average in the recent window. A Lean gap is only “preliminary”, because about half of them lasted in our [backtest](docs/MODEL_VALIDATION.md). A clear recent drop is “potentially outdated”. Mixed windows are “conflicting evidence”.

## When opponents answered

Take the rounds that show a habit. An opponent answered if, after the habit, they cast a suitable kind of utility from within 20 m of the spot. Compare rounds they won with and without such a cast. A round whose only suitable cast has no position joins neither group. The other group is not “no answer”. Most of those rounds had suitable utility somewhere else. The card takes a side only when both groups have eight rounds and the 95% Newcombe interval of the difference excludes zero. Otherwise it shows the counts and says the gap could be chance. Teams choose when to answer, so this cannot show cause.

## Operator setup

Holders come from freeze-end inventory. For each part of the round, take the holder’s first recorded position from a cast, duel or plant. **Forward** is at least 10 m closer to the attackers’ average starting position than the nearest site center. **Deep** is at least 10 m further away. **On site** is between. “Seen” is the number of holder rounds with a position in that window, and it is the denominator. Quiet rounds leave no position, so the result leans toward active rounds. This is straight-line distance, not a held angle.

A player is out if their last life event is a kill, self-kill or team-kill, and back in after a revive. “Kept”, “got another”, “another player” and “team without” compare freeze-end inventory in consecutive rounds of one half. Purchases and transfers are not recorded.

## Round situations

Each row divides rounds won by rounds in that situation. Team loadout totals set the buy levels: eco under 5,000, light under 10,000, half under 20,000 and full above. Rounds 1 and 13 are pistols. Other teams are averaged equally. Opponent strength is not adjusted. A plant counts even when the feed credits only the team. Those 500 plants have no recorded site. Other teams contribute their own most recent series, which can be later than the scouted team’s last game.

## Similar rounds

Compare rounds on the same map and side at freeze end, 20 or 40 seconds. Only earlier events count. Weights are utility 30%, positions 25%, economy 20%, agents 15% and player count 10%. Missing parts are left out and the rest reweighted. The score is overlap, not a probability. The round result is shown but never compared.

## Answers

Questions map to a fixed set of topics. Every number in an answer must come from the counts attached to it, or the answer is withheld. A question about an unknown player, another team, another map or an unsupported topic gets no statistic. A side is applied. A site or player that the record cannot be split by is refused, never ignored.

## STRATOS 4.1

[Utility and weapon definitions](docs/TACTICAL_INTELLIGENCE.md) cover lead-cast denominators, timing windows, five-metre cells and adjacent inventory comparisons.

## STRATOS 4.0

Read [change screening](docs/WEAKNESS_DETECTION.md), [forecast design](docs/PREDICTION_METHODOLOGY.md) and [answer checks](docs/AI_EVIDENCE_VALIDATION.md). A timing cue is a proposed drill instruction.

## STRATOS 3.2 agents

See [agent denominators](docs/AGENT_ANALYTICS_VALIDATION.md) and [ability mappings](docs/ABILITY_MAPPING_REPORT.md). The displayed lineup uses the latest matching roster for player labels. Selections can span different opponents and patches.

## Problem
A coach needs a small set of rounds worth watching before a match. Choose the subject in Team and optionally restrict its opponent, dates, tournament, map, patch, agent, player and side. Click a rate to inspect its positive observations. In patterns, review the source rounds, sample size and late-date recurrence before recommending a counter.

## Series and compositions

A series contributes once if at least one selected map represents it, there is exactly one unreversed series win event, no game exclusions, and ended games match the accepted count. Determine the winner from a strict majority of all accepted maps in that series before map filtering. A supporting round represents each series. Agent picks count each distinct represented map with that agent for the selected team or player, divided by all represented maps. Compositions can include several agents per map, so the percentages need not add to 100.

## Eligibility and reconstruction
Join VAL rows only. Resolve game and roster by session and game ID. Use player IDs to select players and team IDs to establish membership. Display names come from roster metadata. Do not combine renamed players by nickname. Dates are UTC game-start dates. Indexes from invalid sessions and unfinished games are excluded. Require ten roster snapshots, a freeze boundary, an end, a winner for each round, contiguous round numbers and exact per-team final score agreement.

Read compressed JSONL incrementally. The source sequence is authoritative within each feed. A new feed resets state. Skip duplicate IDs, reject sequence gaps and invalid timestamp offsets, and replay retained observations in timestamp, sequence and event order. A full series state replaces the previous state. Merge dictionaries and ID-keyed lists on partial updates. Feed boundary records can omit state. Remove reversed games, reversed rounds and matched prior actions. Quarantine unresolved in-round corrections. The replay shows corrected history rather than a real-time audit of what was known before a rollback.

Freeze-end snapshots provide inventory, player positions, credits, loadout and side. Actor and target positions come from event game state. Clock zero is the timestamp of round-ended-freezetime. Buy is negative, early is [0,20), mid [20,60) and late starts at 60 seconds. Pauses remain in elapsed wall time. Time windows restrict observations and qualifying opening duels. They do not change final outcomes or the freeze snapshot.

## Rates and charts
* Map wins divide winning game IDs by distinct eligible completed games. Round, attack and defense rates use the corresponding completed rounds. A map evidence link points to a representative selected round. The match count is distinct series. Team and individual player filters retain the team's result.
* Opening duel uses the first player-killed-player event, ignoring self/team kills. A player selection must participate. The rate is first kills divided by qualifying first kills plus first deaths. Missing first duels carry no denominator.
* The trade rate divides traded opposing deaths by eligible opposing deaths. A different teammate must kill the original killer later in the same round within the inclusive window, default five seconds. The selected time window applies to the original death. Multiple qualifying deaths may share a round link.
* Mini trends use up to five chronological maps per point. The final five and preceding five are compared in percentage points where enough points exist. Bars and heatmaps use local scales. Compare counts per round and sample sizes across different selections.
* Utility frequency counts distinct eligible rounds with one or more selected casts. A selected ability requires a matching agent inferred from observed casts within the selection. Unknown agent capabilities may leave no eligible data. Cast counts include unmatched origins. Only in-feed casts joined by event ID, player, game and timestamp with valid quality and finite XY contribute to spatial views. Unlinked buy-phase casts are excluded.
* Operator or Odin presence divides rounds with positive inventory quantity at freeze end by eligible rounds with complete selected inventories. Possession outcomes split that population. Consecutive ownership counts matching player IDs in adjacent covered rounds of one map after possession. Repurchases and transfers cannot be separated. There is no reliable purchase, save or active-hand rate in the sample. Compare loadout value using the median of selected freeze-end totals, averaging the two central values for an even sample. The weapon contributes to the value itself. These are descriptive associations.
* Attribute a weapon kill only when exactly one weapon delta increased by one. Opening weapon rate uses qualifying openings with a known weapon. Holder first deaths divide opening deaths of a freeze-end holder by possession rounds with a qualifying opening. Kill heatmaps show killer positions only. The recorded position can lag the engagement.
* Zero-denominator rates render as a dash. Unknown counts should be inspected alongside coverage. Repeated outcomes and opponent selection violate independent sampling assumptions. Treat fewer than ten eligible rounds as a small sample.

## Geometry and patterns
GRID and the supplement use centimetres with Z up. For each Riot Public Content Catalog reference, normalized horizontal position is world Y times xMultiplier plus xScalarToAdd. Vertical position is world X times yMultiplier plus yScalarToAdd. Draw into an equal-scale square and apply the same transform to view direction. Arrows are fixed-length direction glyphs. Map bounds supply a labeled Cartesian fallback with positive Y upward. The 3.1 map reference version is 13.05, so geometry can differ by patch. See NOTICE.md and DATA_AUDIT.md.

Heatmaps accumulate a Gaussian kernel in a 360-square grid and normalize by the local peak, with nonlinear color scaling. Click a hotspot to review the nearest observed point. Repeated-area detection uses a separate density scan in raw centimetres with a four-metre default neighborhood, adjustable from the utility panel. This radius groups nearby casting stances while allowing some interpolation error. It is exploratory and sensitive to movement speed and sample spacing. At least three distinct round IDs are required in each core neighborhood. Density-connected clusters may span more than one radius. Spatial evidence links identify actual member events. The supplement interpolates between samples, usually 5 Hz and only 1 Hz in VCT Americas 2025. A caster's origin and aim cannot establish a landing point. Spatial descriptions refer to the mean position of member events relative to the nearest site label. Map up is north. These are approximate bearings for orientation, not geographic coordinates or named lane boundaries. The game count on each pattern is the number with positive support. The denominator includes eligible rounds on maps without a hit. Holder patterns require complete selected inventories. Missing spatial observations can lower the measured support for casting locations.

Group by map, side, player, agent and skill. Eligible rounds include the same combination of map, side, player and agent. Count each member round once. Sequence patterns use the first two qualifying casts of one player before 20 seconds, including buy time when selected. Rank by the lower Wilson bound with z = 1.96 and show up to 60 patterns. This is a descriptive ordering, without calibrated predictions. When there are at least ten earlier eligible rounds and five on the last date, evaluate recurring candidates using earlier-only cluster centers and a fixed radius. Display the earlier and last-date counts separately. The list itself was selected retrospectively. This is a sensitivity check, not a prospective performance test.

## Replay and reasoning
The browser requests one historical round at a time. Immutable event prefixes have checkpoints every 32 events. Seeking reconstructs the same prefix as stepping. Positions remain visible for four seconds and then disappear. The separate WebSocket supports an offset and speed for clients that stream historical events. The browser uses the HTTP snapshot for deterministic seeking.

STRATOS Analyst resolves known filters and selects a bounded intent. An optional loopback model receives the question only. Pydantic validates the intent. Server code constructs the explanation, numerical claims and links from the same calculations as the dashboard. Rules are the fallback for missing configuration, bad responses or outages. This is scoped question answering with a visible history. It does not learn or predict a future strategy.

## Preparation methods · prep-2.0

Use accepted games only. The two teams are independent samples against all opponents, with the same selected map, tournament, patch, calendar period, side and recent-series cap. Apply the optional player and agent selection only to the opponent. A filtered player comparison with a full team is contextual. It cannot establish superiority. The scope does not filter on whether the selected ability was used. An absent player or agent excludes the map. Historical metadata does not establish which agents were available to pick.

### DNA

The first four dimensions count distinct eligible selected rounds with the following ability events, divided by all eligible rounds. The reference time is freeze end. Negative times are buy phase. Early is [0,20) seconds, mid [20,60), late [60,∞). Short rounds remain in the denominator.

|Dimension|Numerator|Denominator and source|
|---|---|---|
|Early utility|At least one early cast|All selected rounds from player-used-ability|
|Buy phase|At least one negative-time cast|All selected rounds from player-used-ability|
|Layered utility|At least two early casts across the selection|All selected rounds. This measures volume and cannot establish coordination|
|Late utility|At least one late cast|All selected rounds, sensitive to round length|
|Opening win|Selected actor made the first opposing kill|Rounds where selection made or received first opposing kill by timestamp, sequence and ordinal. Exclude rounds without a qualifying duel|
|Operator|At least one selected holder|Rounds with complete selected inventories at freeze end|
|Round win|Official winner is the selected team|All selected rounds including player profiles. This is team context|

Show raw fractions for any positive denominator and a missing state otherwise. Labels below ten observations are limited. A narrower interval needs 30 observations, six series and a nondegenerate 95% interval no wider than 30 percentage points. Each interval resamples entire series with replacement 1,000 times using seed 42, taking the 2.5th and 97.5th percentiles of pooled hit rates. Boundary, degenerate or sparse samples have no interval. Selected patterns suffer selection bias. Series can share opponents and rosters.

Peer mode uses 100 × (count below + half of ties) / number of other teams. Eligible peers use the same constraints and their own most recent N matching series. Require at least 30 eligible rounds, three represented series and five peers. A mixed-side filter retains the observed side mix. No player percentiles, probability interpretation or overall score. The raw subject and comparison traces use the same 0–100% scale.

### Discovery, replication and ranking

Group by team, map, side, player ID and agent. A hit is a distinct round. Search fixed 500 cm square cells anchored at world zero for each named cast and first-kill actor position. The displayed location describes the cell center. Adjacent cells split some clusters. The original Patterns tool still supports radius-based DBSCAN. Other groups use cast plus phase, first two casts before 20 seconds including buy time, or individual freeze-end Operator possession. Missing origins reduce spatial support. The denominator includes the corresponding player-agent-side rounds even without a cast. For holdings require known inventory. Coverage for cells uses located / recorded casts of that ability or located / recorded first kills. Timing and sequence coverage concerns the recorded feed only.

With at least four selected series, reserve the latest floor(N / 3) series. Discover using earlier series only. Otherwise show descriptive findings without later validation. Require at least three discovery hits and the requested overall eligible sample. Each observation is attached to an original round and, when event-derived, the contributing event IDs. An inventory snapshot uses the round ID. The pooled frequency includes later data and is distinct from discovery and replication rates.

Priority is a heuristic for review. Since 5.0 [signature habits](#signature-habits) set the order. Earlier versions, and matchups without a comparison, multiply discovery rate by sqrt(n / (n + 20)), min(supporting series / 3, 1), 0.8 + 0.2 × latest discovery hit index / N, observed completeness, and 1.25 for spatial, opening or holding evidence. With an earlier same-key baseline multiply by 1 + absolute discovery rate difference. Later hit rates never determine rank. Keep up to 80 results, reserving up to five per category. The executive queue removes duplicate player, side and skill combinations before taking five. A frequent pattern may be intentional.

For six or more eligible later series, test whether the pattern occurs at least once in more than half of series, using an upper binomial tail at 0.5. Multiply by all discovery group counts, capped at one. This is a stringent Bonferroni screen conditional on the discovery family. Unequal exposure and dependent series limit interpretation. No posterior prediction or success guarantee follows.

### Evolution and comparison

Compare the selected window with the preceding N eligible series or an explicitly earlier, nonoverlapping period. Subtract earlier rate from recent rate and multiply by 100 for percentage points. Below ten observations in either window show insufficient evidence. With at least six series and 30 observations per window, shuffle whole series between periods 4,999 times with seed 71. Compare absolute pooled rate differences, adding one to numerator and denominator and applying a seven-dimension Bonferroni adjustment. Flag adjusted values below 0.05 for review. The test assumes exchangeable series. Rosters, opponent strength, patches and selection can violate this. A flag cannot establish a strategic cause. Heatmap differences use a 24 × 24 grid of in-bounds interpolated origins per selected round, second minus first, with square-root opacity relative to the largest absolute difference.

## Counterexamples and coaching rules

For each selected finding let E be its eligible round keys, H the observed hits and U the rounds with incomplete locations for the same actor and skill or first kill. Report exceptions as E minus the union of H and U. A known hit still counts if another cast in the same round has no position. Timing and sequence exceptions rely on the observed event feed. Inventory denominators already require known snapshots.

The first distinct active priority with adequate support can be highlighted for review. A candidate with fewer than two supporting series, under 90% location coverage or no later hits is marked for monitoring in the practice plan. Other priorities are alternatives. These are editorial coaching rules. They estimate neither strategic intent nor tactical success. The drill uses the opposing side, observed agent, median timing and comparison opening results. A side-specific selection cannot establish the opposing side's behavior.

The dashboard trend uses the last five represented games ending at each selected game or fewer when the history starts. Cast volume is total recorded selected casts divided by represented rounds. All dates are historical. Dashboard deltas compare two consecutive sets of five maps.
