import { expect, test } from "vitest";
import { agent, agentName, registry, ability, compositions } from "./agents";
import type { Game } from "./lib";
test("registered aliases, historical skills and unsupported names", () => {
  for (const spec of registry) {
    expect(agent(spec.id)).toBe(agent(spec.name));
    for (const s of spec.abilities) expect(ability(s.name, spec.name)).toBe(s);
  }
  expect(agentName(" Kay/O ")).toBe("KAY/O");
  expect(agent("kayo")).toBe(agent("KAY-O"));
  expect(agent("K@AYO")).toBeUndefined();
  expect(agent("__proto__")).toBeUndefined();
  expect(ability("arc-rose", "tejo")).toBeUndefined();
  expect(ability("arc-rose", "vyse")?.icon).toContain("vyse");
  expect(ability("cascade", "harbor")?.legacy).toBe(true);
  expect(ability("stars", "astra")?.slot).toBe("Passive");
});
test("one complete lineup per team-game, preserving repeat picks across maps", () => {
  const roster = ["kay/o", "vyse", "tejo", "waylay", "miks"].map(
    (agent, i) => ({ agent, team: "t", name: "N", pid: String(i) }),
  );
  const game: Game = {
    roster: [...roster, { ...roster[0], team: "other", pid: "6" }],
    map: "test",
    tournament: "synthetic",
    teams: { t: "T", other: "O" },
    winner: "t",
    scores: {},
    patch: "1",
    date: "2025-01-01",
    bounds: {},
    gid: "one",
    sid: "test",
  };
  const groups = compositions(
    [
      game,
      game,
      { ...game, gid: "two", roster: [...roster].reverse(), winner: "other" },
      { ...game, gid: "missing", roster: roster.slice(1) },
    ],
    "t",
  );
  expect(groups).toHaveLength(1);
  expect(groups[0].names).toContain("KAY/O");
  expect(groups[0].games).toHaveLength(2);
  expect(groups[0].games.filter((g) => g.winner === "t")).toHaveLength(1);
});
