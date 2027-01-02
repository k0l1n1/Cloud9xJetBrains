# Coaching workflow benchmark

Windows, Intel Core i5-1235U, 8 GB RAM. Production Next.js and FastAPI on loopback, Chrome via Playwright, 815 accepted series. Results are individual samples under desktop load. See [demo settings](DEMO_DATA_SETUP.md).

|Measurement|2.0 baseline this session|3.0 final private workflow|
|---|---:|---:|
|Dashboard navigation to four cards|1,079 ms|1,414 ms|
|Generate to first visible priority after a previous request|273 ms|559 ms|
|Repeated preparation API, three samples|Not measured this session|158, 130, 118 ms|
|Extended guided sample|Unavailable|4,940 ms|

The new guided sample starts on Overview after chart review. It opens preparation, applies demo filters, generates, selects a utility timing, checks an exception, asks for the leading Operator holder, inspects evidence, requests a drill, adds a task and saves a report. The studio spec counted 11 DOM clicks, five API requests and one page transition during this segment. Keyboard escapes are outside the click count. It excludes drawing, presentation and export. Application restarts were separate from timing. The final run shared CPU with viewport and accessibility checks. An earlier upgraded run measured 3,685 ms for the same segment.

No speed-up is established. Browser rendering and HTTP round trip are separate measurements. Cached HTTP requests were below 500 ms in the measured run. The final UI sample exceeded 500 ms but remained below the ten-second report goal. Do not infer general subsecond interaction, a human time saving or production capacity from these numbers. See [study design](USABILITY_TEST_PLAN.md).
