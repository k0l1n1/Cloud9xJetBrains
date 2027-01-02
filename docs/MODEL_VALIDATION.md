# Validation

Measured on the private import of 815 series on 2 January 2027. Each check uses earlier matches to judge later ones.

## Would the report have helped before the next match?

Each team is scouted using only earlier days, for that team and for every other team. Then its latest match on the map is opened. Up to three headline habits are checked.

The first run showed a fault. Two thirds of headline habits belonged to a player and agent pairing that was not used in the next match. STRATOS 6.1 leaves out roles missing from the latest series. We chose that rule on 60 team and map pairs and confirmed it on 60 others.

| 60 pairs not used to choose the rule | Before | After |
|---|---:|---:|
| Headline habits | 180 | 114 |
| Role was played in the next match | 36% | 92% |
| Seen again, of all headline habits | 20% | 46% |
| Matches with at least one headline | 60 | 43 |

Of the 84 habits that could be tested after the change, **62% were seen again** (95% interval 49–74%). They appeared in 41% of rounds, against 19% for other teams. The reports had said 53%, so expect a habit to be less frequent in the next match than on the card.

Seen again means at least two rounds and 10 points above other teams, in at least eight rounds on that side. The minimum was raised from five rounds to eight, and two sightings required, before these runs. A habit returning does not show that answering it wins rounds.

Reproduce with `scripts/evaluate_checks.py`.

## Do habits last?

Sixty sampled team and map pairs, each finding checked against at least 30 later rounds. “Lasted” means still 10 points above other teams.

| Label at discovery | Findings | Team and map pairs | Lasted |
|---|---:|---:|---:|
| Signature | 62 | 21 | 79% |
| Lean | 247 | 29 | 48% |
| Common | 465 | 30 | 24% |

The average gap for Signature habits shrank from 41 to 29 points. Expect real rates to be lower than the card’s earlier rate. Lean habits lasted about half the time, so 6.0 calls them preliminary. Findings from one team are related, so the effective sample is smaller than the count.

Reproduce with `scripts/evaluate_habits.py`.

## Does round search find similar rounds?

For rounds without a plant at the chosen moment, we checked how often the ten closest earlier rounds later went to the same plant site. Six maps, two moments and up to 250 queries each. Search beat the base rate in all twelve tests, by about 7 to 14 points, with 95% intervals above zero. Examples are Haven 46% against 37% and Ascent at 20 seconds 62% against 50%. The gain is modest. Use matches as examples to watch, not as a forecast.

Reproduce with `scripts/evaluate_similarity.py`.

## Can we forecast the Operator holder? No

| Window | Trials | Brier | Reference Brier | Calibration error |
|---|---:|---:|---:|---:|
| Validation | 140 | .245 | .246 | .165 |
| Final test | 265 | .193 | .239 | — |

The validation window failed on log loss and calibration. Simply repeating the last series’ holder was also as good. STRATOS therefore withholds this forecast and shows counted history.

The agent forecast gates are in the [earlier report](MODEL_VALIDATION_REPORT.md).
