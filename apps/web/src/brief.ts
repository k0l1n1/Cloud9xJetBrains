import { touring } from "./tour";
const demoReports = new Map<string, Report>();
import type { Point } from "./lib";
export type Scope = {
  team: string;
  opponent: string;
  map: string;
  side: string;
  tournament: string;
  since?: string;
  until?: string;
  recent: number;
  minimum: number;
  player: string;
  agent: string;
  patch: string;
  previous_start?: string;
  previous_end?: string;
  previous_event: string;
  previous_patch: string;
};
export type Rate = {
  hits: number;
  total: number;
  rate: number | null;
  ci: number[] | null;
  refs: string[];
  eligible: string[];
  series: number;
};
export type Metric = Rate & {
  name: string;
  formula: string;
  strength: string;
  history: {
    sid: string;
    hits: number;
    total: number;
    eligible: string[];
    refs: string[];
  }[];
};
export type Answer = {
  side: string;
  player: string;
  name: string;
  agent: string;
  skill: string;
  hits: number;
  total: number;
  refs: string[];
};
export type Mark = {
  rid: string;
  zone: string | null;
  eid?: string;
  x?: number;
  y?: number;
};
type Count = { hits: number; total: number; refs: string[] };
export type Holder = Count & {
  player: string;
  name: string;
  agents: Record<string, number>;
  kills: number;
  duels: Count;
  sides: (Count & {
    side: string;
    windows: {
      name: string;
      observed: number;
      zones: Record<string, number>;
      place: { place: string; rounds: number; refs: string[] } | null;
      marks: Mark[];
    }[];
  })[];
};
type Possession = {
  holders: Holder[];
  known: number;
  held: number;
  double: number;
  economy: (Count & { name: string })[];
  runs: Record<string, string[] | undefined>;
};
export type TeamScout = {
  team: string;
  operator: Possession;
  everywhere: Possession;
  situations: (Count & {
    name: string;
    formula: string;
    eligible: string[];
    peer: number | null;
    teams: number;
  })[];
  sites: {
    total: number;
    planted: number;
    unknown: number;
    sites: { site: string; refs: string[]; won: number; median: number }[];
  };
  compositions: {
    agents: string[];
    maps: number;
    wins: number;
    last: string;
    rounds: number;
    round_wins: number;
  }[];
  pools: {
    player: string;
    name: string;
    maps: number;
    agents: { agent: string; maps: number; last: string }[];
  }[];
};
export type Scouted = { rival: TeamScout; ours: TeamScout };
/** One earlier match, scouted with only the days before it. */
export type Checked = Count & {
  kind: string;
  title: string;
  side: string;
  agent: string;
  player: string;
  name: string;
  location: string;
  eligible: string[];
  events: string[];
  before: { hits: number; total: number };
  peer: number;
  outcome: string;
};
export type PastMatch = {
  sid: string;
  date: string;
  tournament: string;
  against: string;
  games: number;
  series: number;
  rounds: number;
  first: string | null;
  last: string | null;
  habits: Checked[];
};
export type Finding = Rate & {
  /** Latest series in a row without this player on this agent. */
  idle?: number;
  status?: string;
  basis?: string;
  tried?: {
    used: number;
    won: number;
    rest: number;
    rest_won: number;
    refs: string[];
    events: string[];
  } | null;
  peer?: {
    rate: number | null;
    teams: number;
    above: number | null;
    edge: number | null;
    label: string;
  };
  later?: string;
  answer?: Answer | null;
  exceptions?: string[];
  pattern_id: string;
  team_id: string;
  map: string;
  location: string;
  kind: string;
  side: string;
  agent: string;
  player: string;
  title: string;
  median: number | null;
  distinct_games: number;
  distinct_series: number;
  wins: number;
  coverage: number;
  events: string[];
  strength: string;
  reason: string;
  interpretation: string;
  action: string;
  alternative: string;
  risk: string;
  drill: string;
  discovery: Rate;
  validation: Rate;
  baseline: number | null;
  adjusted: number | null;
  repeats: number;
};
export type Profile = {
  team: string;
  series: string[];
  dna: Metric[];
  rounds: Record<
    string,
    {
      gid: string;
      n: number;
      date: string;
      patch?: string;
      sid: string;
      side: string;
      win: boolean;
      owners: string[] | null;
      loadout: number | null;
    }
  >;
  players: {
    id: string;
    name: string;
    rounds: number;
    held: string[];
    known: number;
    casts: number;
    openings: string[];
    deaths: string[];
    operator_kills: string[];
  }[];
  points: (Point & { opening: boolean; agent: string })[];
  findings: Finding[];
  screened: number;
  timing: Record<string, number>;
  abilities: Record<string, string[]>;
  weapons: Record<string, number>;
  median: number | null;
  economy: Rate[];
  agents: Record<string, number>;
  mapped: number;
  casts: number;
};
export type Data = {
  vulnerabilities?: {
    index: number;
    refs: string[];
    drop: number;
    confirmed: boolean;
  }[];
  changes?: { status: string; adjusted: number | null }[];
  ours: Profile;
  rival: Profile;
  past: Profile;
  version: string;
};
export type Report = {
  scout?: Scouted;
  data: Data;
  scope: Scope;
  name: string;
  note: string;
  id: string;
};
export type Task = {
  assigned?: string;
  minutes?: number;
  objective?: string;
  instructions?: string;
  finding: Finding;
  name: string;
  status: string;
  note: string;
  priority: string;
  review: string;
  star: boolean;
};
export type SavedBrief = Pick<Report, "id" | "name">;

function withBriefs<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => () => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open("stratos-prep", 2);
    db.onupgradeneeded = () => {
      const store = db.result.objectStoreNames.contains("briefs")
        ? db.transaction!.objectStore("briefs")
        : db.result.createObjectStore("briefs", { keyPath: "id" });
      store.createIndex("summary", ["id", "name"]);
    };
    db.onerror = () => reject(db.error);
    db.onblocked = () =>
      reject(new Error("Close other STRATOS tabs and retry."));
    db.onsuccess = () => {
      const conn = db.result;
      try {
        const tx = conn.transaction("briefs", mode);
        const result = work(tx.objectStore("briefs"));
        tx.oncomplete = () => resolve(result());
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        conn.close();
      }
    };
  });
}

export function storeReport(report?: Report): Promise<SavedBrief[]> {
  if (touring()) {
    if (report) demoReports.set(report.id, report);
    return Promise.resolve(
      Array.from(demoReports.values(), ({ id, name }) => ({
        id,
        name,
      })).reverse(),
    );
  }
  return withBriefs(report ? "readwrite" : "readonly", (store) => {
    if (report) store.put(report);
    const entries: SavedBrief[] = [];
    const cursor = store.index("summary").openKeyCursor(null, "prev");
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (row) {
        const [id, name] = row.key as [string, string];
        entries.push({ id, name });
        row.continue();
      }
    };
    return () => entries;
  });
}

export function loadReport(id: string): Promise<Report | undefined> {
  if (touring()) return Promise.resolve(demoReports.get(id));
  return withBriefs("readonly", (store) => {
    const req = store.get(id);
    return () => req.result;
  });
}
export function change(a: Rate, b: Rate) {
  return a.rate == null || b.rate == null
    ? "Insufficient"
    : (b.rate - a.rate > 0 ? "+" : "") +
        ((b.rate - a.rate) * 100).toFixed(1) +
        " pp";
}
export function value(m: Rate) {
  return m.total
    ? m.hits +
        "/" +
        m.total +
        " · " +
        ((100 * m.hits) / m.total).toFixed(1) +
        "%"
    : "No observations";
}
export function span(p: Profile) {
  const dates = Object.values(p.rounds)
    .map((r) => r.date)
    .sort();
  return dates.length ? dates[0] + " – " + dates.at(-1) : "No rounds";
}
/** Dates and patches of one comparison window, from the rounds it counted. */
export function period(m: Rate, p: Profile) {
  const rows = m.eligible.map((r) => p.rounds[r]).filter(Boolean);
  const dates = rows.map((r) => r.date).sort();
  const patches = [...new Set(rows.map((r) => r.patch).filter(Boolean))].sort();
  return dates.length
    ? `${m.series} series, ${dates[0]} to ${dates[dates.length - 1]}` +
        (patches.length ? `, patch ${patches.join(", ")}` : "")
    : "No recent series";
}
/** Lead with the alternative when opponents did worse after answering near the spot. */
export const doubtful = (f: Finding) =>
  f.basis === "Past rounds do not favor this";
export function interval(m: Rate) {
  return m.ci
    ? "95% series bootstrap " +
        m.ci.map((x) => (x * 100).toFixed(1) + "%").join(" – ")
    : "Interval unavailable";
}
const unusual = (f: Finding) =>
  f.peer?.label === "Signature" || f.peer?.label === "Lean";
/** The player has not had this role in the latest series, so the habit may not return. */
export const benched = (f: Finding) => (f.idle ?? 0) > 0;
/** Unusual habits that dropped in the recent series, or whose role was not used lately. */
export function moved(p: Profile) {
  return p.findings
    .filter(
      (f) =>
        unusual(f) &&
        f.kind !== "Operator" &&
        (benched(f) ||
          (f.later === "Faded" &&
            f.discovery.rate! - f.validation.rate! >= 0.1)),
    )
    .slice(0, 3);
}
/** Plain wording for where the player stood, or when the pattern happens. */
export function spot(f: Finding) {
  if (f.location) return "From " + f.location.replace(/^centered /, "");
  const band = f.title.split(" · ")[1];
  return (
    {
      buy: "Before the barriers drop",
      early: "In the first 20 seconds",
      mid: "Between 20 and 60 seconds",
      late: "After the 60-second mark",
    }[band] ??
    (f.kind === "Sequence"
      ? "First two abilities, within 20 seconds"
      : "At freeze end")
  );
}
export function standing(f: Finding) {
  return f.peer?.rate == null
    ? (f.status ?? f.strength)
    : f.later === "Faded" && unusual(f)
      ? "Moved away"
      : f.peer.label === "Common"
        ? "Normal for the agent"
        : Math.round(f.peer.rate * 100) + "% for other teams";
}
export function top(p: Profile, tasks: Record<string, Task>) {
  const list: Finding[] = [];
  // Snapshots made before the comparison existed, and small datasets, keep their own order.
  const current = p.findings.some((f) => f.peer?.rate != null)
    ? p.findings.filter((f) => unusual(f) && f.later !== "Faded" && !benched(f))
    : p.findings;
  for (const f of current)
    if (
      tasks[f.pattern_id]?.review !== "Dismissed" &&
      !list.some(
        (g) =>
          f.player === g.player &&
          f.side === g.side &&
          g.title.split(" · ")[0] === f.title.split(" · ")[0],
      )
    )
      list.push(f);
  return list.slice(0, 5);
}

const OUR_SIDE: Record<string, string> = {
  defender: "When we attack",
  attacker: "When we defend",
};
export type Call = {
  f: Finding;
  cue: string;
  action: string;
  backup: string;
  who: string;
};
/** The report as short instructions, grouped by the side our players are on. */
export function calls(
  habits: Finding[],
  tasks: Record<string, Task>,
  words: (f: Finding) => { cue: string; action: string; backup: string },
): { side: string; calls: Call[] }[] {
  return ["defender", "attacker"]
    .map((side) => ({
      side: OUR_SIDE[side],
      calls: habits
        .filter((f) => f.side === side)
        .map((f) => ({
          f,
          ...words(f),
          who:
            tasks[f.pattern_id]?.assigned ??
            (f.answer ? `${f.answer.name}, ${f.answer.skill}` : ""),
        })),
    }))
    .filter((g) => g.calls.length);
}
export function callText(name: string, groups: ReturnType<typeof calls>) {
  return [
    name,
    ...groups.map((g) =>
      [
        g.side.toUpperCase(),
        ...g.calls.map(
          (c, i) =>
            `${i + 1}. Expect ${c.cue}\n   Do: ${c.action}\n   Who: ${c.who || "Not assigned"}\n   Backup: ${c.backup}`,
        ),
      ].join("\n"),
    ),
  ].join("\n\n");
}

export function schedule(tasks: Task[], minutes: number) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 480) return [];
  let remaining = minutes;
  return tasks
    .filter(
      (t) => t.status && t.status !== "Completed" && t.review !== "Dismissed",
    )
    .flatMap((t) => {
      const duration = t.minutes ?? 15;
      if (!Number.isInteger(duration) || duration < 1 || duration > remaining)
        return [];
      remaining -= duration;
      return [{ task: t, duration }];
    });
}
export function verifiedRate(m: Rate, p: { rounds: Record<string, unknown> }) {
  const eligible = new Set(m.eligible);
  return (
    m.total === eligible.size &&
    m.total === m.eligible.length &&
    m.hits === m.refs.length &&
    m.hits === new Set(m.refs).size &&
    m.refs.every((r) => eligible.has(r)) &&
    m.eligible.every((r) => Object.hasOwn(p.rounds, r)) &&
    (m.total === 0 ? m.rate === null : m.rate === m.hits / m.total)
  );
}
