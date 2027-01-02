# Full dataset performance

## STRATOS 6.1

Measured on 2 January 2027 with the full private import, on a PC with other projects open.

|Measurement|6.0|6.1|
|---|---:|---:|
|Click to first finding, matchup selected six seconds earlier|6.9 s|0.07 s|
|Click to first finding in the browser test, clicked at once|—|0.4 s|
|Cold preparation request|2.8–3.4 s|1.5–1.9 s|
|Same map, another matchup|4.1 s|1.6 s|
|Past match check, five matches, first visit|—|7.1 s|
|Height of the opened report at 1440 px|7,278 px|1,707 px|
|Buttons on the opened report|198|31|

The report is requested when the teams and map are chosen, so a slow machine still waits. The comparison data for one map stays in memory, about 90 MB. Results were identical to the old query for 1,275 findings. When the PC ran out of memory, pages took over 30 seconds.

## STRATOS 6.0

Measured on 2 January 2027 with the full private import, one request at a time.

|Request|First time|Repeat|
|---|---:|---:|
|Preparation|2.8–3.4 s|0.1 s|
|Operator, situations and lineups|2.4–3.9 s|0.01 s|
|Counted answer|0.3 s|0.3 s|
|Similar rounds on a map|about 2 s|0.01 s|

Both reports load together. The first finding appeared about 8 to 10 seconds after a cold click, and under one second when cached. Three test suites at once slowed a cold report to 24 seconds, so this is a one-coach tool. The new panels add 150–190 KB to a report of 4–7 MB. They add no stored data. The normalized import is still 212 MB. The fictional league uses 3 MB.

## STRATOS 4.0

Local Windows measurements are indicative, not service guarantees. The initial synthetic guided path took 1,546 ms with nine instrumented clicks and three API requests. In 4.0 the forecast adds a local read. Cached forecast generation is keyed by catalog revision. No model artifacts are written to disk. Scoped requests use abort signals. The rehearsal timer is cleared on pause and unmount.

The ten-cycle historical switch check exercised nine team, map and agent choices per cycle. Collected JS heap changed from 8.91 to 9.48 MB with no reported browser errors. This short sample cannot rule out leaks. The first historical demo under clean-install and container build load exceeded the two-second overview and three-second preparation targets. Cached regeneration completed in about 1.07 s. Private logs contain the measurements. No production latency guarantee is implied.

## Earlier baseline

Measured locally on 31 December 2026 on Windows, Core i5-1235U and 8 GB RAM. The production client and local API shared the machine with other desktop processes. Measurements are samples, not guarantees.

## Import and storage

|Measure|Result|
|---|---:|
|Source verification and acquisition including 82 reused feeds|395 s|
|Normalization including per-series checks|1,474.5 s|
|Mean importer rate|0.581 series/s|
|Elapsed from download start to last checkpoint, overlapping work|26 min 31 s|
|Full release verification after ingestion|about 1 min 45 s|
|Source files including metadata and documentation|1,027,535,385 bytes|
|Normalized partitions and audit markers|215,512,535 bytes|
|Database with migrated SQLite file|215,533,015 bytes|

The Settings storage indicator counts referenced compressed inputs and database files. It excludes documentation, shared metadata, logs, backups and caches. The pipeline used up to three workers. Sampled available memory fell below 400 MiB while other tools ran. Admission dropped to one worker under pressure. Ingestion completed without an out-of-memory exit. No continuous paging trace was collected.

## Local application

The API warms the home team at startup. A fresh Chrome page reached dashboard cards in 2.52 s on the first production workflow. Separate launches reached them in 1.49 s before query optimization and 1.47 s afterwards. With simultaneous independent SQL and API checks, the second production workflow took 5.55 s to display cards, missing the 3 s target under contention. These include network and render time after service startup. The API measurements below use a persistent local HTTP client with compression. First means the first request for that filter after restart. The operating system could still cache files.

|Request|First ms|Repeat median ms|Repeat maximum ms|
|---|---:|---:|---:|
|Catalog|67.8|58.6|60.8|
|Default team, already warmed|139.5|114.7|135.1|
|One map|214.4|30.8|31.1|
|One opponent|248.7|39.9|41.3|
|Large team history|1,770.0|249.8|320.9|
|One side|1,465.4|155.5|159.4|
|One replay|113.1|91.9|96.8|

The default used ten repeats, replay five, the others two. Separate replay rounds returned in 95.0 ms median and 102.9 ms maximum. The first Settings status scan took 1.44 s. The catalog transferred 264,436 bytes for 1,934,590 decoded bytes. The largest measured team payload transferred 2,009,044 bytes for 9,113,833 decoded bytes. Pagination applies to games and saved reports. Team analysis retains one bounded response. The display caps points at 30,000 and flags clipping. Metrics and cluster calculations use eligible rows before this cap.

The initial broad team request took 3.60 s, missing the 2 s target. Projecting only necessary columns and reading the selected roster and its casts while preserving both teams' duel events reduced the observed time to 1.77 s. The attack-side request varied from 1.27 to 1.47 s. Repeated analytical requests stayed under 500 ms in this run. Concurrent work and cache eviction can increase latency.

Five Chrome navigation loops with explicit garbage collection retained one document, 398 listeners and 3,151 nodes per sample. Used JS heap rose from 17.42 to 17.53 MB. This short check does not establish long-term leak freedom. No sustained multi-user load or frame-time guarantee was tested.

## Match preparation · 1 January 2027

Same Windows i5-1235U and 8 GB host. Production services were restarted with the full local release of 815 accepted series, 1,956 games and 40,010 rounds. See [reproduction](DEMO_DATA_SETUP.md). The reference request covers one map, both sides, two independent ten-series histories and a preceding opponent window. No artificial delay or inference service. The OS file cache was left intact.

|Measurement|Result|
|---|---:|
|Initial local preparation request after catalog load during development|1.42 s|
|Initial cohort request during development, separate on-demand action|3.66 s|
|Final Chrome click to visible priority, warmed route|401 ms|
|Three subsequent compressed HTTP requests on a reused client|108, 100, 107 ms|
|Content-Length per repeat|1,090,738 bytes|
|Dashboard arrival in final Chrome workflow|1.224 s|
|Final three licensed workflows, serial|37.5 s|

The click measurement starts after the toolbar renders. The edge-case retry previously exercised that scope. The repeated API median was 107 ms including local response transfer. Cached preparation met the 500 ms target and the measured report path met the ten-second target. Initial peer computation is slower. Dashboard arrival includes navigation. There is insufficient evidence for a general subsecond filter-update guarantee. See the table above for filter variability.

Preparation and peers have separate bounded caches. Individual reports retain interactive point sets. IndexedDB now lists only summary keys and reads the body on selection. A short browser check exercised loading a previous-schema report. No extended 2.0 memory soak, frame-rate guarantee or measured reduction in manual coaching time.

## STRATOS 3.0

See [reproduction and measurements](COACHING_BENCHMARK.md). The final warm API median was 130 ms for the reference request. Response Content-Length was 1,109,350 bytes. A concurrent desktop sweep increased browser contention. The native launcher now checks API health before serving the frontend. No new full-import benchmark was needed because the existing private partitions were reused.
