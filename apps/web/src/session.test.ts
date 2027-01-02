import { expect, test } from "vitest";
import { schedule, verifiedRate, type Task, type Rate } from "./brief";
test("whole drills respect time and status", () => {
  const drills = [
    { minutes: 45, status: "Planned" },
    { minutes: 10, status: "Completed" },
    { minutes: 20, status: "Planned" },
    { minutes: 10, status: "Practicing" },
  ] as Task[];
  expect(schedule(drills, 60).map((x) => x.duration)).toEqual([45, 10]);
  expect(schedule(drills, 30).map((x) => x.duration)).toEqual([20, 10]);
  expect(schedule(drills, -1)).toEqual([]);
});
test("reject invented counts, duplicate and orphan evidence", () => {
  const p = { rounds: { a: {}, b: {} } };
  const r = {
    hits: 1,
    total: 2,
    rate: 0.5,
    refs: ["a"],
    eligible: ["a", "b"],
  } as Rate;
  expect(verifiedRate(r, p)).toBe(true);
  for (const x of [
    { hits: 2 },
    { refs: ["x"] },
    { eligible: ["a", "a"] },
    { rate: 0.8 },
  ])
    expect(verifiedRate({ ...r, ...x }, p)).toBe(false);
});
