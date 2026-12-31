# Developer guide

1. Run python scripts/run.py setup. For day-to-day work, run python scripts/run.py dev and open http://127.0.0.1:3127. Restart the local API after changing Python source.
2. Read DATA_SETUP.md before using licensed material. For isolated tests on a clean machine, run python scripts/run.py verify with both local ports free. This creates and removes its own independent dataset. Never mix test and licensed state.
3. Use apps/api/app/grid.py for stream and state semantics, ingestion.py for reconciliation, analytics.py for approved aggregations, routes.py for HTTP and WebSocket, and coach.py for reports and intent handling. Bump the importer version when changing partition semantics. Keep source-order handling deterministic.
4. Change app/models.py before altering the contract. Run python scripts/run.py generate. The checked-in src/api.d.ts is generated. Client view types refer to it. Use src/coords.ts for projection, board.tsx for drawing, and reducer.ts for replay state.
5. Add regression tests and run verify. Follow TESTING.md for private checks. Inspect git diff --cached --name-only before committing. Exclude source files from the GRID starter, any extracts and all private reports from every revision.

The desktop workspace uses the project .venv. Paths for the private inputs, state and optional model are server-only. Keep the API on loopback.
