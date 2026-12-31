import catalog from "./catalog.json";
import type { Game } from "./lib";
export type XY = [number, number];
export function calibration(game: Pick<Game, "map" | "bounds">) {
  const spec = catalog.maps[game.map as keyof typeof catalog.maps];
  if (spec) {
    const [mx, ox, my, oy] = spec.transform;
    return {
      art: true,
      sites: spec.sites as Record<string, number[]>,
      project: (x: number, y: number): XY => [y * mx + ox, x * my + oy],
    };
  }
  const { min, max } = game.bounds,
    span = Math.max(max.x - min.x, max.y - min.y, 1) * 1.1;
  return {
    art: false,
    sites: {} as Record<string, number[]>,
    project: (x: number, y: number): XY => [
      0.5 + (x - (min.x + max.x) / 2) / span,
      0.5 - (y - (min.y + max.y) / 2) / span,
    ],
  };
}
