# Reference calibration

Each entry below is **supported with documented limitations**. The official transforms use centimetres in the horizontal world plane. Elevation is omitted. The normalized image origin is top left. Positive world Y moves right, positive X moves up. For coefficients in table order, `u = mx*y + ox`, `v = my*x + oy`. Inverse coordinates are `x = (v-oy)/my`, `y = (u-ox)/mx`. Full precision lives in the registry. Neither axis is clamped. Image limits are [0, 1). Feed bounds describe a different extent and can omit valid observations.

| Slug | mx, ox, my, oy (rounded) | Analytical callouts in cm | Display centers in cm |
|---|---|---|---|
| abyss | 8.0999998e-05, 0.5, -8.0999998e-05, 0.5 | A (4300, -200) · B (-4425, -1175) | A (4975, -1051) · B (-5147, -1543) |
| ascent | 7.0000002e-05, 0.81389499, -7.0000002e-05, 0.57324201 | A (6154, -6626) · B (-2344, -7549) | A (6068, -7179) · B (-3148, -7742) |
| bind | 5.9000002e-05, 0.57694101, -5.9000002e-05, 0.96756601 | A (10748, 2664) · B (11108, -4831) | A (10854, 2518) · B (11761, -4820) |
| breeze | 7.0000002e-05, 0.465123, -7.0000002e-05, 0.83307803 | A (4825, 6325) · B (6450, -5650) | A (5487, 6081) · B (7819, -4669) |
| corrode | 7.0000002e-05, 0.52615798, -7.0000002e-05, 0.5 | A (3458, -1825) · B (-2717, -1175) | A (4371, -1835) · B (-3801, -1789) |
| fracture | 7.7999997e-05, 0.556952, -7.7999997e-05, 1.1558861 | A (8126, 3374) · B (8178, -5942) | A (8345, 4085) · B (8128, -5870) |
| haven | 7.5000004e-05, 1.09345, -7.5000004e-05, 0.64272797 | A (6309, -9226) · B (1885, -9231) · C (-2378, -9011) | A (6704, -9563) · B (1924, -9323) · C (-2639, -9817) |
| icebox | 7.2000003e-05, 0.46021399, -7.2000003e-05, 0.30468699 | A (-6400, 3200) · B (1725, 2575) | A (-6981, 3720) · B (1230, 2132) |
| lotus | 7.2000003e-05, 0.45478901, -7.2000003e-05, 0.91775203 | A (7736, 5557) · B (6368, 668) · C (6677, -4266) | A (8358, 5995) · B (6775, 198) · C (6312, -4698) |
| pearl | 7.7999997e-05, 0.48046899, -7.7999997e-05, 0.91601598 | A (6614, 5570) · B (5800, -2850) | A (7707, 4723) · B (6612, -3781) |
| split | 7.7999997e-05, 0.842188, -7.7999997e-05, 0.69757801 | A (6589, -6761) · B (-2167, -6265) | A (7747, -6601) · B (-1561, -6676) |
| summit | 7.5000004e-05, 0.047401, -7.5000004e-05, 0.97889102 | A (7675, 11600) · B (8550, 1375) | A (7176, 11619) · B (9032, 1129) |
| sunset | 7.7999997e-05, 0.5, -7.7999997e-05, 0.515625 | A (1000, 3200) · B (-600, -5850) | A (1798, 4103) · B (1287, -4731) |

## Independent checks

The coefficients came from Riot before validation. We compared the same historical freeze positions, casts, kills and completed plants with native PNG alpha and ten alternatives including reflections, rotations, swapping raw axes, a horizontal shift and centered scaling. The published orientation ranked highest on all listed plans. Additional checks covered finite pairs, inversion and visual inspection of projected observations and objective clusters. No fitted telemetry coefficients were used. Missing coordinates stayed missing. The private report contains per-map counts and numerical diagnostics.

Analytical distances use approximate public Site callout positions for continuity. Display letters use the mean position of shaded site pixels grouped by nearest callout, transformed back to world units and rounded to centimetres. These centers can fall on cover. A plant can occur anywhere within the playable site, so distance to a callout measures dispersion, not ground-truth projection error. No independently surveyed wall or floor control points are available.

Version 13.05 is the single reference. Matching bounds allow comparison in a shared world frame. Neither a matching patch prefix nor a high alpha score guarantees unchanged geometry. Avoid exact wall, entry-zone, projectile or floor claims. Aim indicators show direction only.
