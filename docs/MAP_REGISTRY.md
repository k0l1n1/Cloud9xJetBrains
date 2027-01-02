# Map registry and repair

[The registry](../apps/web/src/catalog.json) is shared by the browser and Python. Keys are canonical slugs. The ID is the Riot UUID. Original GRID keys stay on matches, evidence and saved boards. Lookup accepts display names, UUIDs, asset paths and reviewed aliases, ignoring case and outer whitespace. Bounds come from the active game. Catalog version identifies reference art, separate from each game patch.

## Check or recover

```powershell
py -3.12 scripts/sync_map_assets.py --check
py -3.12 scripts/sync_map_assets.py --download-missing
.venv/Scripts/python scripts/sync_map_assets.py --validate --installed
py -3.12 scripts/sync_map_assets.py --report --metadata private/PublicContentCatalog.json
```

Only download-missing uses the network. It requests individual compressed PNG ranges, verifies the reviewed bytes and creates missing files exclusively. Existing changed files cause failure. Metadata comparison uses an extracted official catalog. The installed check needs an authorized local installation. Rebuild and restart after repairs.

## Onboard a reference

1. Check the original map identifier, dates and release against independent sources. Leave uncertain names unregistered. Require reliable evidence for aliases.
2. Stage permitted files outside the web directory. Match UUIDs and display names. Inspect transparent pixels, layout, sites and orientation. Verify the ZIP member CRC and record the compressed payload offset, size, method and decoded file hash. If upgrading the pinned archive, review every range and entry before promotion.
3. Add the entry and files together. Record callout and display coordinates separately. Set legacyScatter only for maps previously drawn on the equal-scale fallback. Test reciprocal projection and independent observations before updating the verification date.
4. Run asset checks, the test suite and private alignment checks. Inspect all affected surfaces. Unknown or incompatible frames require side-by-side review. Do not fit coefficients to the validation points.
