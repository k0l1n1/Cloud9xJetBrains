# STRATOS 6 implementation record

Started from 5.0.0, commit `e813480`. Phases 5.1 to 6.0 were built together and released as one version, so there are no separate 5.x releases.

| Phase | Status | Notes |
|---|---|---|
| 0 Baseline audit | Verified | 43 Python and 15 web tests passed before changes |
| 5.1 Accuracy and trust | Verified | One 5 m radius for all teams, visible windows, evidence labels, corrected wording |
| 5.2 Utility and Operator | Verified | Operator setup by time and depth, possession runs, buy levels |
| 5.3 Similar rounds | Verified | Retrieval with reasons, result filter and side-by-side replay |
| 5.4 Patterns | Verified | Habit and situation comparison against equal team averages |
| 5.5 Counter-strategy | Verified | Results when opponents answered nearby, own-player options |
| 5.6 Lineups and self-scouting | Verified | Lineups, agent pools, intentional habits |
| 5.7 Predictive validation | Verified | Backtests run. The Operator holder forecast failed and is withheld |
| 5.8 Evidence-based answers | Verified | Counted answers only. No language model writes the text |
| 5.9 Studio and experience | Verified | Navigation regrouped. Existing drawing tools already met the list |
| 6.0 Delivery | Implemented | See below |

## 6.0 items

| Item | Status |
|---|---|
| Fictional sample league and read-only demo mode | Verified on Windows |
| Demo container | Verified in CI for commit `b12a970`. Not run on this PC because Docker is not running |
| Independent recalculation | Verified. Defects fixed and listed in the [QA report](QA_REPORT.md) |
| Security review | Verified. History scan, dependency audit, host check |
| Public hosting, video, Devpost entry | Blocked. Needs the entrant |
| JetBrains IDE, Junie or Air evidence | Blocked. Needs the entrant |
| Expert coach review, screen-reader test | Deferred. Needs people |
| Plant-site, win or round forecasts | Deferred. No reliable signal was shown, and a weak forecast would mislead |
| Landing positions | Deferred. The data records only where the caster stood |
