import { test, expect } from "vitest";
import { changes, killBand } from "./tactical";
import type { Analysis } from "./lib";
test("only compare sole holders across adjacent same-side rounds", () => {
  const rounds: Analysis["rounds"] = [
    ["a"],
    ["b"],
    null,
    ["a"],
    ["b", "c"],
    ["c"],
    [],
    ["a"],
    ["a"],
  ].map((owners, n) => ({
    owners,
    n,
    rid: String(n),
    side: "defender",
    gid: "g",
    kills: 0,
    casts: 0,
    economy: null,
    opening: null,
    win: false,
  }));
  expect(changes(rounds).map((p) => [p.from, p.to])).toEqual([
    ["a", "b"],
    ["a", "a"],
  ]);
  for (const patch of [{ gid: "other" }, { side: "attacker" }, { n: 4 }])
    expect(changes([rounds[0], { ...rounds[1], ...patch }])).toEqual([]);
});

test("freeze and timing boundaries", () => {
  expect([-1, 0, 19.99, 20, 40, 60].map(killBand)).toEqual([
    "buy",
    "0–20s",
    "0–20s",
    "20–40s",
    "40–60s",
    "60s+",
  ]);
});
