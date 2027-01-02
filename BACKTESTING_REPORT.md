# Backtesting Report

Open Data status → Model validation. A cold request to GET /api/v1/data/forecast recomputes the rolling backtest. The middle and final 20% of dates are screened separately. Fixed constants are not selected using the holdout. The final window updates historical counts after each date. Outcomes from one series never contribute to its own features. Results and reference IDs stay local.
