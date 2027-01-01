import { test, expect } from "vitest";
import { reference, calibration, inFrame, scatter, compatible } from "./coords";
import catalog from "./catalog.json";
const bounds = { min: { x: -500, y: -200 }, max: { x: 500, y: 200 } };
test("all registered plans support round trips and no implicit mirroring", () => {
  for (const spec of Object.values(catalog.maps)) {
    expect(reference(spec.id)).toBe(reference(" " + spec.slug.toUpperCase()));
    expect(reference(spec.assetPath)?.slug).toBe(spec.slug);
    const cal = calibration({ map: spec.slug, bounds, patch: "1.00" });
    expect(cal.status).toMatch(/differ/);
    expect(cal.url).toBe("/catalog/" + spec.slug + ".png");
    for (const [x, y] of Object.values(cal.sites)) {
      const p = cal.project(x, y);
      expect(inFrame(p)).toBe(true);
      expect(cal.project(x + 50, y)[1]).toBeLessThan(p[1]);
      expect(cal.project(x, y + 50)[0]).toBeGreaterThan(p[0]);
      const [a, b] = cal.inverse(...p);
      expect(a).toBeCloseTo(x, 8);
      expect(b).toBeCloseTo(y, 8);
    }
  }
});
test("unknown frames and legacy grid drawings", () => {
  expect(reference("__proto__")).toBeUndefined();
  const g = { map: "abyss", bounds };
  expect(compatible(g, { ...g, map: "summit" })).toBe(false);
  expect(
    compatible(g, { ...g, bounds: { ...bounds, min: { x: 0, y: 0 } } }),
  ).toBe(false);
  const old = scatter(bounds),
    cal = calibration(g);
  expect(cal.project(...old.inverse(...old.project(15, 90)))[0]).toBeCloseTo(
    cal.project(15, 90)[0],
  );
  expect(inFrame(cal.project(Number.NaN, 0))).toBe(false);
  expect(inFrame(cal.project(50000, 0))).toBe(false);
  expect(calibration({ ...g, map: "new" }).art).toBe(false);
});
