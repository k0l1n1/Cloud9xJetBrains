# Full VALORANT integration

1. Confirm participant authorization and the active judging window. Pin the official commit and compare its manifest with the local index.
2. Use D:/STRATOS-DATA with a restricted ACL. The previous 82-series checkout is 117 MB and state is 21 MB. Budget 1.4 GB compressed, 0.2–0.5 GB normalized, up to 2 GB scratch and backups, with a 5 GiB free-space floor. Stream one series per worker. Never expand the 160 GB feed to disk.
3. Verify reused and new inputs against Git blob hashes. Track retries and results independently per series. Copy coaching records with SQLite backup. Preserve the live source and state.
4. Reconcile every partition with official sessions and scores, distinguish exclusions and failures, check relationships and compare unchanged sample rows. Independently sample raw events and aggregate SQL.
5. Optimize the catalog and analytics. Add local-only management and searchable selectors. Validate filters, evidence, replay, reports and browser performance.
6. Promote only validated state. Verify production startup and preserve the old configuration and coaching database for rollback. Document gaps and private logs separately.
