# STRATOS 3.2 agent integration checklist

## Catalog and data

- [x] Capture pre-upgrade utility screens and direct portrait responses. Keep historical screenshots local.
- [x] Compare the installed game rosters to active GRID player entries. Separate reference-only characters from observed agents.
- [x] Check UUIDs, roles, names, ability slots, historical ability aliases and anonymous fallback behavior. Preserve the original GRID keys.
- [x] Replace the incomplete portrait allowlist with [one registry](AGENT_REGISTRY.md). Include the same file in the API container.
- [x] Verify [Riot asset provenance](AGENT_ASSET_SOURCES.md), file digests, alpha, dimensions, decoding and selective restoration.
- [x] Validate pick denominators and distinct team games. Check finite origins independently from cast counts. See [analytics](AGENT_ANALYTICS_VALIDATION.md).

## Coach workflow

- [x] Use the registry for dashboard picks, role filters, player associations and team lineups. Link lineups to their rounds and utility.
- [x] Resolve ability labels and artwork in utility, evidence, replay, preparation and printable output. Keep native selection controls text-readable.
- [x] Review tactical point details, whiteboard agent and ability tokens, canvas loading and annotation persistence.
- [x] Review operator attribution, coaching labels, comparison and reporting. Keep historical evidence and possessions distinct from inferred outcomes and purchases.
- [x] Add Agent health to Data status alongside Map health. Include origin coverage, unknown identities, metadata version, diagnostic retry and analysis links.
- [x] Test invalid identities, forced image failure and fallback, repeated switches, desktop and mobile, saved preparation reload and PDF rendering.

## Release checks

- [x] Run lint, type checks, unit and integration tests, production build and browser tests.
- [x] Validate installed data and map references in place. Check the local API and saved reports.
- [x] Document [test results and limits](AGENT_TEST_REPORT.md). Keep images of match evidence, PDFs and measured historical tables under the ignored private directory.

Future catalog releases require a fresh review. The offline validator checks against a pinned release. It cannot discover a newer remote release offline.
