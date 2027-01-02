# STRATOS analytical dictionary

## STRATOS 6.0

|Field|Meaning|
|---|---|
|`status`|Evidence label for a finding|
|`spot`|Center of the 5 m circle in game centimetres|
|`tried`|Habit rounds split by whether opponents answered within 20 m. `used`, `won`, `rest`, `rest_won`, and `unknown` for rounds left out. Null without a position|
|`basis`|Why the response is offered, from past rounds, our own use or coaching rules|
|`windows[].observed`|Operator rounds with a recorded position in that window. The denominator for zones|
|`situations[].peer`|Equal average of other teams. Null with too few teams|
|`score`|Weighted overlap between two rounds from 0 to 1. Not a probability|
|`/ready` `sample`|True only for the fictional league|

## STRATOS 4.0

A preparation recent value of zero requests all eligible series. There is no implicit earlier comparison in that mode. A null forecast probability means withheld. Scenario seconds describe display time per annotation.

## STRATOS 3.2 agents

The local GET /api/v1/data/agents endpoint returns raw agent keys, distinct games, distinct rounds and roster appearances. Each observed target includes casts, located origins, distinct recorded slots and mapping status. See [validation](AGENT_ANALYTICS_VALIDATION.md).

## STRATOS 3.1 map update

`GET /api/v1/data/maps` groups rounds by original map slug. Positions count located freeze-end snapshots. Casts count ability events and origins count the finite subset. Kills count finite killer origins. Located is the sum of these three finite counts. Outside counts located pairs beyond the half-open normalized image. Suppress the rate for unsupported transforms. No deduplication across different observation types is implied.

The private path contract is in [full setup](FULL_DATASET_INTEGRATION.md). Source IDs are opaque strings. The [methodology](../METHODOLOGY.md) defines denominators and selection.

|Layer|Keys|Values and null semantics|
|---|---|---|
|Index and metadata|series ID, session, game ID|Parent event, stage, teams, final winner and scores. Session validity and active players gate ingestion.|
|Partition audit|sid and games[].gid|Map, UTC date, patch, team names, roster, bounds, version, hashes, exclusions and source-type counters.|
|rounds|rid = game ID plus dot plus round number|sid, gid, n, winner, session and millisecond start, freeze, end timestamps.|
|roster|rid, pid|Team, side, name, agent, freeze x/y in cm, money, loadout value and item IDs. Unknown inventory is null.|
|events|eid with parent rid|Kind, actor, target, team, stamp, sequence, ordinal, seconds relative to freeze, weapon, origin and target coordinates, quality, slot, charges, direction and velocity. Unknown positions remain null.|
|Preparation|version and normalized input|ours and rival are independently capped histories. past is an earlier sample of the rival. changes is aligned with the DNA dimensions.|
|Rates|name or pattern_id within a preparation|hits, total, nullable rate, nullable interval, eligible round IDs and positive refs. history is chronological. Percentiles are separate from raw rates.|
|Finding|pattern_id|SHA-256 prefix of method, team, map and pattern key. Stable coaching key across reports. Never use it as an event ID. events records original IDs. refs and eligible join to rounds. discovery and validation are disjoint.|
|Private coach database|docs(kind,key)|SQLite JSON report snapshots and notes keyed by report UUID or round. SQL creates the table on demand.|
|Browser workspace|IndexedDB stratos-prep, store briefs|Snapshots keyed by generation time. Updating a saved snapshot replaces that ID. Regeneration creates a new ID.|
|Local preferences|prep-scope and stratos-review-v2|Most recent filter settings and pattern-keyed decisions, bookmarks, drills, priority, status and notes for this browser profile.|

No external telemetry or AI account is required. URLs can contain team, player and round identifiers. Treat URLs, screenshots, reports, browser profiles and backups as private. Use the same hostname and browser profile to reopen saved work.

## Additional preparation fields

`exceptions` contains eligible round keys with no recorded hit and no unresolved location for the relevant candidate. Older snapshots can omit the property. Regenerate before comparing exceptions. The implicit unresolved count is total minus hits minus exceptions. Board paths are pairs in normalized map space. They represent manual instructions, never GRID observations.
