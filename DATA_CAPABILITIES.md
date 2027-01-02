# Evidence matrix

## STRATOS 4.0

The available labels support historical agent pick evaluation. No physical gameplay simulation or observed ability effectiveness is inferred. See [model card](MODEL_CARD.md).

## STRATOS 3.2 agents

[Agent coverage](AGENT_COVERAGE_REPORT.md) includes portraits, roles, utility identities and lineup summaries. The tactical board supports coach-authored agent and ability tokens. These are instructions, separate from event observations.

## STRATOS 3.1 map update

All [registered maps](MAP_COVERAGE_REPORT.md) support local plans, approximate site labels, cast density, replay and annotations. Equal-scale world plots remain available for unknown maps. No collision, floor, line-of-sight or projectile model is implied.

## Version 2 analytical scope

Repeated setup counts reflect observed positions at the instant of casting. Aim vectors do not give impacts, collision points, placements, line of sight or confirmed trap coverage. Treat Cypher Trapwire, Killjoy Alarmbot, Vyse Shear and Chamber Trademark as cast evidence when present under the chosen filters. Search by the recorded skill slug. A two-cast sequence does not establish intent. Avoid naming a cast a flash, recon or smoke based on coordinates alone.

Operator and Odin possession is observed at freeze end. Holder continuity is a shared player across adjacent snapshots. A player kill can be attributed to one weapon delta where available. There is no defensible transaction probability, purchase price, weapon hand-off, ability landing, continuous path or classified aggressive angle from these observations alone. Position and possession are separate evidence streams. See [field definitions](DATA_DICTIONARY.md).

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

## 3.0 scope

Use Check official GRID release on the managed installation to compare index revisions. No files are activated by that check. A recent release does not imply that a particular team has recent matches. Read the displayed latest date for the selected scope. See [remaining limits](KNOWN_LIMITATIONS.md).
