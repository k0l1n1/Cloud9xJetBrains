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
export type Finding = Rate & {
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
export function interval(m: Rate) {
  return m.ci
    ? "95% series bootstrap " +
        m.ci.map((x) => (x * 100).toFixed(1) + "%").join(" – ")
    : "Interval unavailable";
}
export function top(p: Profile, tasks: Record<string, Task>) {
  const list: Finding[] = [];
  for (const f of p.findings)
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
