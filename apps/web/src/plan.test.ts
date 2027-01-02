import { expect, test } from "vitest";
import { callText, calls, top, type Finding, type Profile } from "./brief";

const habit = (id: string, more: Partial<Finding>) =>
  ({
    pattern_id: id,
    player: id,
    side: "defender",
    title: "alarmbot",
    later: "Held up",
    idle: 0,
    peer: { rate: 0.1, teams: 9, above: 9, edge: 0.4, label: "Signature" },
    ...more,
  }) as Finding;

test("a role missing from the latest series never leads the plan", () => {
  const p = {
    findings: [habit("old", { idle: 1 }), habit("now", {})],
  } as Profile;
  expect(top(p, {}).map((f) => f.pattern_id)).toEqual(["now"]);
});
test("calls are grouped by our side and keep a coach's assignment", () => {
  const list = [habit("a", {}), habit("b", { side: "attacker" })];
  const words = () => ({ cue: "Cue.", action: "Act.", backup: "Wait." });
  const groups = calls(
    list,
    { a: { assigned: "Mia" } } as unknown as Parameters<typeof calls>[1],
    words,
  );
  expect(groups.map((g) => g.side)).toEqual([
    "When we attack",
    "When we defend",
  ]);
  const text = callText("A vs B", groups);
  expect(text).toContain("\n   Who: Mia\n");
  expect(text).toContain("Who: Not assigned");
});
