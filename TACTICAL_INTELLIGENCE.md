# Tactical Intelligence

## Utility

Select a team and displayed map. Clear the round selector to compare rounds. Pair counts are ranked by distinct supporting rounds, with twelve rows per page. Both casts must occur in the same round, for different teammates, strictly ordered and at most five seconds apart. Both must be before freeze end or both during play. Intervening events are allowed. The active time filter applies to both. Player, agent and ability filters select the lead cast. Cast origin coverage does not determine eligibility.

Each denominator contains the distinct rounds on that map and side with the lead agent and ability. Each numerator counts rounds containing at least one qualifying match with the follow-up agent and ability. The displayed median uses the first observed qualifying pair per supporting round. Other rounds lack that observed match in the selected window. At least two rounds are required to list a pair. Pairs can overlap, so their shares need not sum to 100%. Multiple comparisons, short samples and common utility make coincidence possible. No landing, team intent, success or causal effect is inferred.

## Operator and Odin

The profile and board use the displayed map. A local side selector also narrows the inventory comparison. The kill window affects the board and profile kills. Summary cards and the overall timing chart use the broader selection. Buy phase precedes zero. Live timing windows start at 0, 20, 40 and 60 seconds with exclusive upper bounds. Opening kills are first in the round before filtering for shooter, weapon or time.

Repeated cells group finite shooter coordinates on a fixed five-metre grid within player, agent, window, map and side. The most frequently represented cell is shown when it spans two or more distinct rounds. Its center is a reference, not an exact setup. Map points may be clipped for display. Aggregates use the full eligible stream. A kill cannot establish how long a position was held, line of sight or how aggressive an angle was.

The change denominator counts adjacent round pairs in the same game and side where both freeze-end inventories establish exactly one holder. Missing, zero, multiple and nonconsecutive snapshots are excluded. Different player IDs count as a change. Clear player and agent filters for comparisons. No weapon purchase, drop, transfer or save is established.

## Checking the release

Run `py -3.12 scripts/run.py verify`. The tests cover cast boundaries, different actors, duplicate events, missing coordinates, opening order, time bins, inventory gaps, same-side eligibility and filter controls. Additional local SQL checks compare independent event self-joins and ordered kill windows across three historical map samples. Keep all match-derived results private.
