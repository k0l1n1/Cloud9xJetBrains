import { test, expect } from "vitest";
import { translate, type Mark } from "./ink";
test("move preserves normalized geometry and original annotation", () => {
  const m: Mark = {
    path: [
      [0.25, 0.5],
      [0.75, 1],
    ],
    label: "",
    color: "#fff",
    tool: "Arrow",
  };
  expect(translate(m, 0.125, -0.25).path).toEqual([
    [0.375, 0.25],
    [0.875, 0.75],
  ]);
  expect(m.path[0]).toEqual([0.25, 0.5]);
});
