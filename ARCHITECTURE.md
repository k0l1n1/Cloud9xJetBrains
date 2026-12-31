# System design
```mermaid
flowchart LR
  CSV[Local CSV indexes] --> Import[Streaming Python importer]
  ZST[GRID + supplements] --> Import
  Import --> P[Parquet per series]
  P --> D[DuckDB]
  D --> A[Deterministic Python analytics]
  A --> API[FastAPI v1]
  SQLite[Private SQLite] <--> API
  API --> UI[Next.js coach workspace]
  UI --> Print[Local print and PNG]
```
The managed writer checks official Git objects, hashes each input and checkpoints each series. Up to three Python workers stream Zstandard frames. Below 1,251 MiB of available RAM concurrency drops to two, below 551 MiB to one, and below 221 MiB no new work starts. A full freeze snapshot permits selective decoding. A partial snapshot triggers a fresh pass merging entity state by ID. Per-series validation uses a single DuckDB thread with a 192 MB limit. The managed repair path checks staged files and replaces each file separately, publishing the audit marker last. A partition replacement spans multiple files. Stop analytical reads during repairs and resume after interruption.

Game IDs link series summaries with rounds. A round ID combines a game ID and round sequence. The roster key adds the player ID. Replay and cast observations share an event ID. Map, player and tournament context comes from the retained game metadata. Trades, opening outcomes and tactical patterns are computed on demand. A separate SQLite primary key combines document type with report or round ID.

The API warms the default team and caches six analyses. It selects Parquet files by matching games with two DuckDB threads and a 256 MB limit per connection. Managed revisions use partition directory timestamps, so use the publisher for repairs. A missing .managed marker selects the slower audit-file scan. Report history is paginated. Responses over 8 KiB support gzip. Dataset jobs run only from fixed local routes with an allowlisted action, origin and header. No shell arguments are accepted from users.

Treat game and player IDs as strings. Filter invalid sessions and rolled-back games. Bound memory to one series per worker. Publish completed partitions before marking progress. Keep user state separate from regenerated observations. Use same-origin browser requests and loopback services for a single coach. Only permit enumerated analytical operations. Never send feed rows to a model.
