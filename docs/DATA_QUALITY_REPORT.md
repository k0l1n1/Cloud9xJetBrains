# GRID data quality

## STRATOS 4.0

See [model validation](MODEL_VALIDATION_REPORT.md) for eligibility. Prediction evaluation excludes ambiguous series dates and incomplete or repeated-agent lineups.

## Reconciliation of the pinned VALORANT index

|Measure|Count|
|---|---:|
|Official indexed series and verified local feeds|857|
|Official supplement files acquired|856|
|Series with at least one accepted game|815|
|Series excluded completely|42|
|Failed or unaccounted for|0|
|Official game metadata rows|2,081|
|Invalid-session game rows|98|
|Valid finished games before quality checks|1,983|
|Games excluded after quality checks|27|
|Games available for analysis|1,956|
|Rounds|40,010|
|Freeze-end player snapshots|400,100|
|Replay events|3,125,073|
|Team IDs|160|
|Player IDs|814|
|Agent names|29|
|Parent events with accepted games|38 of 39|
|Map names|13|

The tournament metadata has 63 IDs under 39 parent events. The series index provides parent event and stage labels. The UI groups by parent event. There are 54 distinct event and stage pairs with accepted games out of 56 indexed pairs. One parent event has no accepted games. Counts are distinct IDs for teams and players, regardless of renames.

## Exclusions and denominators

Forty series had no valid completed session. Two more lost all four of their candidate games to incomplete round, timeline or roster checks. Those four are included in the 25 incomplete games. Two further games had unresolved corrections or repeated rounds. These 27 exclusions account for the difference between 1,983 eligible candidates and 1,956 accepted games. A scoreless round without a confirmed winner prevents reconciliation even when the other round wins add up to the official score.

The importer also records 87 rollback IDs and two further invalid-session IDs outside the finished, valid candidate set. These explain why the low-level audit counts 116 excluded identifiers. Do not subtract 116 from official game totals. The documented merged maps have no valid finished session here. Explicit exclusions remain in place if a future source revision changes those flags.

Only 730 series qualify for series win rates under the complete-series rule in [methodology](../METHODOLOGY.md). Individual valid games still contribute to map and round statistics. No accepted freeze snapshot lacked an inventory. Inventory indicates possession at freeze end. It cannot establish purchase, save, transfer or active-hand status. Of 280,011 opposing kills, 269,673 had one attributable weapon delta. The other 10,338 remain unknown.

## Ability observations

|Observation|Count|
|---|---:|
|Accepted casts|1,322,283|
|Matched supplement records|1,318,173|
|Usable interpolated origins|1,314,631|
|Excessive interpolation gap|3,278|
|Missing later sample|264|
|Unmatched event|4,110|

All accepted series have a supplement. Link coverage is 99.69% of recorded casts. Origin coverage is 99.42%. Keep casts with no spatial information in frequency and timing counts. The spatial plots use usable origins only. A caster origin does not establish a landing, effect, damage or tactical intent. Private grouped counts are available in validation/coverage.json. Do not extrapolate coverage to unrecorded actions.

## Maps and evidence limits

The 13 map names are Abyss, Ascent, Bind, Breeze, Corrode, Fracture, Haven, Icebox, Lotus, Pearl, Split, Summit and Sunset. All thirteen have 13.05 reference art in STRATOS 3.1. Earlier validation snapshots reflect the catalog installed at the time. World Y projects right and world X projects up. Distance uses centimeters. The bounds and alpha checks in the release pass are diagnostics. A point over opaque artwork does not prove walkability or current patch accuracy. No patch-specific geometry was inferred.

All 373,270 freeze observations on maps with art projected into the image. The other 26,830 use fallback coordinates. Of 1,223,693 usable cast origins on reference maps, three project outside the image. The canvas can clip them and heatmap pixels outside the image are skipped. Their coordinates and analytical counts remain unchanged. Another 90,938 origins use the fallback. All 22 site anchors project into the image, including two on transparent pixels. Verify anchors against patch-specific VOD before relying on precise site distances.

The importer processed 924 reversal operations and reported no duplicate IDs within the session event counters. The exact global replay ID check found no duplicate. The supplement files also contained 113,918 records flagged outside GRID. In accepted series 17,369 linked-source rows had no retained cast after filtering. These counts do not add to the replay cast denominator.

Relative to the baseline, new connection events belong to player activity. Player and team objective reversals cancel the last matching event. Timeout reversals describe clocks. Series validation changes are resolved through official session metadata. Excluded sessions never supply round evidence. The independent raw check is a sample. Historical replay uses events and discrete snapshots, without continuous player movement. Interpret trends as descriptive evidence and confirm tactical recommendations against VOD.
