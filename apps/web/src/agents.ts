import data from "./agents.json";
import type { Game } from "./lib";
export const registry = Object.values(data.agents);
export const version = data.version;
export const verified = data.verified;
type Spec = (typeof registry)[number];
export type Ability = {
  name: string;
  slot: string;
  aliases: string[];
  icon: string | null;
  legacy?: boolean;
};
const index = new Map<string, Spec>();
const skills = new Map<string, { agent: Spec; skill: Ability }[]>();
const clean = (s: string) => s.trim().toLowerCase();
const key = (s: string) => clean(s).replace(/[^a-z0-9]/g, "");
for (const a of registry) {
  for (const n of [a.name, a.slug, a.id, ...a.aliases]) {
    const k = clean(n);
    if (index.has(k) && index.get(k) !== a)
      throw Error("Conflicting agent aliases");
    index.set(k, a);
  }
  for (const skill of a.abilities)
    for (const k of new Set([skill.name, ...skill.aliases].map(key))) {
      skills.set(k, [...(skills.get(k) ?? []), { agent: a, skill }]);
    }
}
export const agent = (name: string) => index.get(clean(name));
export const agentName = (name: string) => agent(name)?.name ?? name;
export function ability(target: string, owner?: string) {
  const matches = skills
    .get(key(target))
    ?.filter((s) => owner === undefined || agent(owner) === s.agent);
  return matches?.length === 1 ? matches[0].skill : undefined;
}
export const skillName = (target: string, owner?: string) => {
  const v = ability(target, owner);
  return v && key(target) === key(v.name)
    ? v.name
    : v
      ? target.replaceAll("-", " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : target;
};
export const options = (names: string[], label: (s: string) => string) =>
  Object.fromEntries(names.map((k) => [k, label(k)]));
export function compositions(games: Game[], team: string) {
  const groups = new Map<string, { names: string[]; games: Game[] }>();
  const seen = new Set<string>();
  for (const g of games) {
    if (seen.has(g.gid)) continue;
    const names = g.roster
      .filter((p) => p.team === team)
      .map((p) => agentName(p.agent))
      .sort();
    if (
      names.length !== 5 ||
      new Set(names).size !== 5 ||
      names.some((n) => !n)
    )
      continue;
    seen.add(g.gid);
    const k = JSON.stringify(names);
    const group = groups.get(k) ?? { names, games: [] as Game[] };
    group.games.push(g);
    groups.set(k, group);
  }
  return Array.from(groups.values()).sort(
    (a, b) => b.games.length - a.games.length,
  );
}
