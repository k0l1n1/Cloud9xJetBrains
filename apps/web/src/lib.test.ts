import { test, expect } from "vitest";
import { calibration } from "./coords";
import {
  metricSeries,
  type Analysis,
  percent,
  splitTime,
  initial,
  query,
  type Point,
  type Game,
} from "./lib";
import { checkpoints, advance, initialFrame } from "./reducer";
test("time, coverage and filters", () => {
  expect(percent(1, 4)).toBe("25.0%");
  expect(percent(0, 0)).toBe("—");
  expect(splitTime(-63)).toBe("−1:03");
  expect(
    query({ ...initial("T"), start: 0, map: "lotus", agent: null }),
  ).toContain("start=0");
});
test("lotus site A aligns with the public catalog reference", () => {
  const { project } = calibration({ map: "lotus" } as Game);
  const [u, v] = project(7736, 5557);
  expect(u).toBeCloseTo(0.855, 2);
  expect(v).toBeCloseTo(0.361, 2);
  expect(project(6368, 668)[0]).toBeCloseTo(0.503, 2);
});
test("scatter keeps equal distances", () => {
  const { project } = calibration({
    map: "unknown",
    bounds: { min: { x: 0, y: 0 }, max: { x: 20, y: 10 } },
  });
  expect(project(10, 5)).toEqual([0.5, 0.5]);
  expect(project(11, 5)[0]).toBeCloseTo(project(10, 4)[1]);
});
test("checkpoint playback never includes future deaths", () => {
  const events = Array.from(
    { length: 76 },
    (_, i) =>
      ({
        kind: i === 35 ? "player-killed-player" : "player-used-ability",
        target: "p",
        actor: "q",
        x: i,
        y: i,
      }) as Point,
  );
  const read = checkpoints(events);
  for (const n of [0, 25, 32, 35, 36, 45, 64, 76])
    expect(read(n)).toEqual(events.slice(0, n).reduce(advance, initialFrame()));
  expect(read(35).alive.p).toBeUndefined();
  expect(read(36).alive.p).toBe(false);
});
test("equal timestamp stepping hides inventory until freeze actually ends", () => {
  const read = checkpoints(
    [
      "game-started-round",
      "round-ended-freezetime",
      "player-selfkilled-player",
      "player-selfrevived-player",
    ].map(
      (kind) => ({ kind, actor: "p", target: "p", sec: 0, x: null }) as Point,
    ),
  );
  expect(read(1).freezeEnded).toBeUndefined();
  expect(read(2).freezeEnded).toBe(true);
  expect(read(3).alive.p).toBe(false);
  expect(read(4).alive.p).toBe(true);
});
test("uncovered map windows keep their place on a trend", () => {
  const a = {
    rounds: Array.from({ length: 12 }, (_, i) => ({
      gid: String(i),
      opening: i === 0 ? true : i > 6 ? false : null,
    })),
  } as Analysis;
  expect(metricSeries(a, 2)).toEqual([
    1,
    1,
    1,
    1,
    1,
    null,
    null,
    0,
    0,
    0,
    0,
    0,
  ]);
});
