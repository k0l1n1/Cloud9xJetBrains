# Private import audit
For the complete pinned index use the [release counts and exclusions](DATA_QUALITY_REPORT.md) and [independent checks](DATASET_VALIDATION.md). The original sample serves as the comparison baseline.

## Historical baseline

The measurements below are aggregate checks of one local selection for judging. Choose val/series.csv entries with a team name containing Cloud9, G2 Esports, Sentinels or NRG. Use scripts/audit.py with the project virtual environment to reproduce counts for the current import.

|Check|Observed|
|---|---:|
|Series with at least one eligible map|82|
|Distinct team IDs|28|
|Started game IDs / analyzed maps|212 / 206|
|Completed eligible rounds|4,343|
|Normalized replay events|356,560|
|Freeze-end player snapshots|43,430|
|Missing inventory, position, money or loadout value at freeze end|0% each|
|Ability events in accepted rounds|156,832|
|Usable origin and aim|155,869 (99.39%)|
|Unmatched / gap exceeded / missing after|444 / 482 / 37|
|Unlinked supplement observations across source files|13,048|
|Series without supplement / duplicate event IDs|0 / 0|
|Opposing player kills|30,008|
|Unknown weapon delta|1,058 (3.53%)|
|Missing kill positions|0%|
|Item pickups|9,360, all spike|
|Confirmed purchases|No event coverage|

## Quality review

Importer v5 restored 56 team-attributed spike plants and 10 team-attributed explosions. All earlier event rows, rounds and player snapshots remained unchanged in the local comparison. See [QA report](QA_REPORT.md) for the independent checks.

The CLI status output lists every raw type and count. Families observed include feed boundaries, series validation and invalidation, game clocks, pick/ban, freeze time, timeouts, player damage, team damage, kills, self-kills, revivals, casts, spike pickup/drop, orb capture, plant, defuse milestones, explosion, round winners, game winners, series winners and corrections. The private audit.json alongside each partition retains raw type and quality counters. Raw counts include subsequently reversed or excluded observations.

Five games were explicitly rolled back. A sixth map in series 2819676 had a scoreless round 13, 19 starts and 18 wins. It is excluded rather than assigning a fictitious winner or renumbering the feed. The other map remains eligible. Across valid games, primary-key checks compare event IDs, player-round pairs and observed round winners against metadata. Missing records can still bias observed rates. A populated snapshot is not proof that the upstream telemetry was exhaustive.

Public catalog images were checked against the fraction of freeze-end positions projecting onto nontransparent floor-plan pixels, rounded to whole percentages. Fracture scored 98%, Icebox 99%, and Ascent, Lotus, Pearl, Split, Bind, Haven and Sunset 100%. This checks orientation and gross alignment. It cannot verify individual walls for each patch. Callout centers can fall on cover, especially on Lotus and Sunset. Breeze has a transform but no games in this batch. The original audit predates the [3.1 reference update](MAP_CALIBRATION_REPORT.md) for Abyss, Corrode and Summit. No location model predicts final ability placement.
