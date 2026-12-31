# Evidence matrix

The managed import retains slot, charges consumed and available three-dimensional caster motion alongside each verified cast. Separate the number of linked records from the number with usable origins. Position means caster location. The private coverage file groups observations by tournament, map, team, player, agent and UTC date. [Read the limitations](DATA_QUALITY_REPORT.md).
Inspected the starter at af2355877299e99b27e247951415e6fb5a40fc82, its README, agent instructions, proprietary license, supplement schema, VAL index and six metadata tables. Probed 2748746 (VCT), 2775984 (Ascent) and Cloud9 GC. The vendor index describes 857 series with 856 supplements, including invalid and incomplete sessions.

|Question|Source|Boundary|
|---|---|---|
|Which rounds?|session, game ID, game-started-round, team-won-round, game-ended-round|Validate against final games and scores. Sequence restarts per feed.|
|When?|UTC occurredAt, round-ended-freezetime|Relative seconds include pauses. Negative means buy phase.|
|Where was a cast?|in_grid, grid_event_id, interpolated.position and view|Use quality ok. 1 Hz in Americas 2025, typically 5 Hz elsewhere. No landing points or movement trace.|
|Who held an Operator?|Full freeze-end player inventory items with positive quantity|No purchase stream observed. No proof of active hand, transfer or save.|
|Who killed whom?|actor and target, actor.stateDelta.game.weaponKills, state.game.position|Event location, never a continuous angle.|
|Whose agent?|val rosters keyed by session/game/player, stable team ID|Roster changes affect comparisons.|
|Map?|GRID map.bounds min/max in cm, public calibration references when available|Use equal scale. No invented walls.|
|What can leave the machine?|Original code, aggregate exhibits for judging|No raw records, extracts or derived databases. [License](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) applies during the hackathon including judging.|

The starter warns about missing or merged maps, reversed games, duplicate sessions and an unsupplemented series. Exclude suspect games from tactical recommendations. Supplements outside the feed are excluded, which can undercount pre-round setups.
