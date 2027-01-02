# Agent metric validation

Agent picks use distinct represented team games before agent and ability filters. Player, competition, opponent, map, patch, dates, side and round-number eligibility still apply. A selection's map win rate counts wins over represented games. Round wins count won rounds over selected complete rounds. Opening success uses first enemy duels involving the selected players. Operator presence uses known freeze inventories. A possession is not a purchase.

Compositions use a sorted five-agent set per team game in the active selection. Incomplete and duplicate lineups within a game are excluded. Repeated use across games is counted once per game. Frequencies use all complete lineups in scope. Win rates use only known winners. The role selector changes which portraits are shown. It does not change the lineup denominator.

Health counts unique games and rounds separately from team-player-game appearances. Both sides may use the same agent. Ability counts join the actor to the same round, player and team. Coordinate coverage counts finite pairs over casts, including casts without a supplement in the denominator.

Private cross-checks compared roster identities against the original active roster index, grouped casts and finite origins against an independent partition query, and one eligible team-map selection per agent against game and round totals, possession, opening duels, cast totals and an original event ID, actor and target. This is sampled raw-event reconciliation. It does not establish accuracy for every historical filter combination.

For every eligible game, the team and player identities were compared as sets with the active roster index. Independently grouped five-agent lineups matched the TypeScript composition function by team, names, pick count, wins and decided games. Winner labels for this check came from the same game catalog. The check validates grouping and denominators, not the upstream result feed.
