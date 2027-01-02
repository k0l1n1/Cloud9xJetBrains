# Adding and checking agents

[agents.json](../apps/web/src/agents.json) is shared by Python and TypeScript. Display names, UUIDs and explicit aliases resolve to stable slugs. Preserve the original roster value on evidence, reports and query links. Keep unknown IDs distinct. Use a neutral fallback and keep the events. Publish only reviewed public references.

From the project root after setup, use the project Python environment.

```powershell
.venv/Scripts/python scripts/sync_agent_assets.py --check
.venv/Scripts/python scripts/sync_agent_assets.py --validate --installed
.venv/Scripts/python scripts/sync_agent_assets.py --report --metadata private/agents/PublicContentCatalog.json
.venv/Scripts/python scripts/sync_agent_assets.py --download-missing
```

Only download-missing uses the network. Check and validate audit the same local hashes, decoded dimensions, alpha and associations. Installed checks the active private partitions. Metadata accepts an independently obtained official catalog file and detects changed versions, IDs or slots. Downloads require byte-range support and the pinned Pillow encoder. A changed digest stops activation. Existing damaged files must be staged outside the web root for review before restoration.

For a new release, compare the official character and role UUIDs with playable metadata. Stage each reviewed source image separately and validate its ZIP checksum and visual identity. Update the [manifest](../scripts/agent_assets.json) with member, version, compressed payload offset, length, compression method, source digest, target limit, output dimensions and digest. Keep retired skills separate. Add the registry entry, review any alias collision and test before promoting. Rebuild and restart after changing catalog files. Data status refresh retries the current installation without upgrading it.
