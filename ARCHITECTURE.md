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
Treat game and player IDs as strings. Filter invalid sessions and rolled-back games. Bound memory to one series per worker. Publish completed partitions before marking progress. Keep user state separate from regenerated observations. Use same-origin browser requests and loopback services for a single coach. Only permit enumerated analytical operations. Never send feed rows to a model.
