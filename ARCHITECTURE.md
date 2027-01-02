# System design

## STRATOS 4.0

The API caches a rolling pick backtest by catalog revision. Read /api/v1/data/forecast locally. Preparation adds optional vulnerability evidence. Tasks and strokes accept optional fields to preserve older records. The demo opens in a separate tab.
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

## Preparation and coaching state

Next.js keeps the preparation views under the existing workspace shell. The dynamic Tactical DNA route can preselect a subject. The `prep` URL parameter contains filters. Avoid sharing internal URLs, exports and reports outside authorized use. A generated scope is independent of legacy head-to-head analytics.

1. POST `/api/v1/preparation` validates scope and date order. The API takes each team's most recent eligible series separately and rejects overlapping custom history. A DuckDB query reads selected games in chronological order. Opposing kills remain visible when computing first contact.
2. The profile builder indexes players, events and denominators by round. It computes seven dimensions, repeated observations, reference frequencies, later-series checks and two-window differences. A four-entry cache uses the dataset revision and serialized filters. No model generates facts.
3. POST `/api/v1/preparation/peers` runs only when requested. It gathers comparable histories with DuckDB and stores up to five revision-scoped responses. Small or incompatible populations produce unavailable values.
4. The browser cancels superseded generations, retains the latest result in memory and stores explicit snapshots under IndexedDB `stratos-prep`. A compound key index lists titles and dates without reading report bodies. Saving an edited snapshot updates the existing entry under the same ID. Regenerating creates a new ID. Browser-local `prep-scope` and `stratos-review-v2` hold selections, annotations, bookmarks and practice decisions. Clearing site data removes these. Loopback host and port must match.
5. The shared inspector reads original round evidence on demand. Round notes and older reports still use SQLite. Replay aligns comparisons on seconds from freeze end. Printed reports use the selected snapshot plus current review decisions. Regenerate old snapshots after an import change before relying on evidence links.

All snapshots, exports and test artifacts can contain restricted information. Include the browser profile, print output and backups in private retention and deletion procedures. The local installation has no multi-user authentication boundary.

## STRATOS 3.0 workspace

The shell still uses existing routes and API types. Coach and Analyst preferences and sidebar width persist in local storage. The dashboard lists IndexedDB summary keys. Selecting one sends its ID through session storage to the preparation view, which fetches just that body. The canvas projects both observations and a separate normalized ink overlay. Three local slots per subject and map hold version-independent annotations. Ink never enters the source pipeline.

The local launch command starts Uvicorn and checks health before serving Next.js. The managed release endpoint requires a local origin and header. It reads the official Git HEAD, compares input checkpoint revisions and, only when different, checks the CSV index for added and absent IDs. This read-only action does not change the reviewed pin. Resume and retry retain the existing integrity checks.
