import catalog from "./catalog.json";
import type { Game } from "./lib";
export type XY = [number, number];
type Input = Pick<Game, "map" | "bounds"> & Partial<Pick<Game, "patch">>;
const normalize = (s: string) => s.trim().toLowerCase();
const index = new Map(
  Object.values(catalog.maps).flatMap((s) =>
    [s.slug, s.displayName, s.id, s.assetPath, ...s.gridAliases].map(
      (key) => [normalize(key), s] as const,
    ),
  ),
);
export function reference(name: string) {
  return index.get(normalize(name));
}
export function inFrame([u, v]: XY) {
  return (
    Number.isFinite(u) &&
    Number.isFinite(v) &&
    u >= 0 &&
    u < 1 &&
    v >= 0 &&
    v < 1
  );
}
export function scatter({ min, max }: Game["bounds"]) {
  if (
    !min ||
    !max ||
    ![min.x, min.y, max.x, max.y].every(Number.isFinite) ||
    min.x >= max.x ||
    min.y >= max.y
  ) {
    const invalid = (): XY => [NaN, NaN];
    return { project: invalid, inverse: invalid };
  }
  const span = Math.max(max.x - min.x, max.y - min.y, 1) * 1.1,
    x0 = (min.x + max.x) / 2,
    y0 = (min.y + max.y) / 2;
  return {
    project: (x: number, y: number): XY => [
      0.5 + (x - x0) / span,
      0.5 - (y - y0) / span,
    ],
    inverse: (u: number, v: number): XY => [
      x0 + (u - 0.5) * span,
      y0 - (v - 0.5) * span,
    ],
  };
}
export function calibration(game: Input) {
  const spec = reference(game.map);
  const [mx, ox, my, oy] = spec?.transform ?? [];
  if (
    !spec ||
    !mx ||
    !my ||
    !spec.transform.every(Number.isFinite) ||
    spec.transform.length !== 4
  )
    return {
      art: false,
      url: "",
      digest: "",
      status: spec ? "Missing calibration" : "Unknown identity",
      sites: {} as Record<string, number[]>,
      ...scatter(game.bounds),
    };
  const version = spec.versions.find(
    (ver) =>
      game.patch && (ver === game.patch || ver.startsWith(game.patch + ".")),
  );
  return {
    art: !!spec.minimap?.url,
    url: spec.minimap?.url ?? "",
    digest: spec.minimap?.sha256 ?? "",
    status: !spec.minimap?.url
      ? "Missing artwork"
      : version
        ? "Reference · approximate sites"
        : "Reference · historical layout may differ",
    sites: spec.labels as Record<string, number[]>,
    project: (x: number, y: number): XY => [y * mx + ox, x * my + oy],
    inverse: (u: number, v: number): XY => [(v - oy) / my, (u - ox) / mx],
  };
}
export function compatible(a: Input, b: Input) {
  const spec = reference(a.map);
  return (
    !!spec &&
    !!spec.transform &&
    !!a.bounds.min &&
    !!a.bounds.max &&
    !!b.bounds.min &&
    !!b.bounds.max &&
    spec === reference(b.map) &&
    a.bounds.min.x === b.bounds.min.x &&
    a.bounds.max.x === b.bounds.max.x &&
    a.bounds.min.y === b.bounds.min.y &&
    a.bounds.max.y === b.bounds.max.y
  );
}
