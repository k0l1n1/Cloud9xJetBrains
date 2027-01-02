import { workspaceStorage } from "./tour";
import { AgentHealth } from "./agent-health";
import { Agent, Skill, printReady } from "./agent-ui";
import { agentName, skillName, options } from "./agents";
import { useState, useEffect, useRef, useEffectEvent } from "react";
import { flushSync } from "react-dom";
import {
  ArrowUpRight,
  ChevronRight,
  ClipboardPlus,
  Download,
  Presentation,
  Save,
  ScanLine,
} from "lucide-react";
import {
  type Workspace,
  type S,
  type Point,
  initial,
  request,
  distinct,
  title,
  percent,
  cast,
  useData,
} from "./lib";
import {
  schedule,
  verifiedRate,
  spot,
  standing,
  type Scope,
  type Finding,
  type Profile,
  type Report,
  type Task,
  type Data,
  type Scouted,
  doubtful,
  change,
  interval,
  span,
  value,
  top,
  storeReport,
  type SavedBrief,
  loadReport,
} from "./brief";
import { InspectRounds, Difference } from "./inspect";
import { Modal, Select, Empty, RoundList } from "./shared";
import { reference, compatible } from "./coords";
import { MapHealth } from "./map-health";
import { Board } from "./board";
import { Dataset } from "./dataset";
import { Signatures, heading, sides } from "./signature";
import { CallSheet, PastMatches } from "./plan";
import { Tabs, View, type ViewId } from "./views";
import {
  read as readSetup,
  Analyst,
  Lineups,
  OperatorSetup,
  Similar,
  Situations,
} from "./scout";
import "./prep.css";

type Proof = {
  name: string;
  ids: string[];
  pair?: string;
  events?: string[];
  detail?: string;
};
type Show = (proof: Proof) => void;
const reviewKey = "stratos-review-v2";
const read = <T,>(key: string, other: T): T => {
  try {
    return JSON.parse(workspaceStorage().getItem(key) || "null") ?? other;
  } catch {
    return other;
  }
};
let latest: Report | undefined;
// A report is requested as soon as the teams and map settle, so the click rarely waits.
const ready = new Map<
  string,
  { data: Promise<Data>; scout: Promise<Scouted> }
>();
function prepare(s: Scope) {
  const key = JSON.stringify(s);
  let entry = ready.get(key);
  if (!entry) {
    const data = request<Data>("/preparation", "POST", s);
    // The server shares one machine with the browser. Findings come first.
    entry = {
      data,
      scout: data.then(() => request<Scouted>("/preparation/scout", "POST", s)),
    };
    ready.set(key, entry);
    for (const old of [...ready.keys()].slice(0, -3)) ready.delete(old);
    const forget = () => {
      if (ready.get(key) === entry) ready.delete(key);
    };
    entry.data.catch(forget);
    entry.scout.catch(forget);
  }
  return entry;
}
function start(section: string): ViewId {
  return (
    (
      {
        "tactical-dna": "profile",
        evolution: "profile",
        predictability: "map",
      } as Record<string, ViewId>
    )[section] ?? "plan"
  );
}
function uniq(ids: string[]) {
  return Array.from(new Set(ids));
}
function roster(w: Workspace, p: Profile) {
  const ids = new Set(Object.values(p.rounds).map((r) => r.gid));
  return w.c.games.filter((g) => ids.has(g.gid));
}
function indicator(n: number, d: number) {
  return d ? percent(n, d) : "Unavailable";
}
function TeamRadar({
  rival,
  ours,
  peers,
  onSelect,
  focus,
}: {
  rival: Profile;
  ours: Profile;
  peers?: Peer[];
  onSelect: (i: number) => void;
  focus: number;
}) {
  const labels = [
    "Early",
    "Buy",
    "Layered",
    "Late",
    "Openings",
    "Operator",
    "Wins",
  ];
  const coord = (i: number, v: number) => {
    const theta = (2 * Math.PI * i) / labels.length;
    return [190 + 115 * v * Math.sin(theta), 150 - 115 * v * Math.cos(theta)];
  };
  const ring = (rs: number[]) =>
    rs.map((r, i) => coord(i, r).join(",")).join(" ");
  return (
    <svg
      className="radar"
      viewBox="0 0 380 300"
      aria-label="Tactical DNA by dimension"
    >
      {[0.25, 0.5, 0.75, 1].map((r) => (
        <polygon
          key={r}
          points={ring(labels.map(() => r))}
          fill="none"
          stroke="#344964"
        />
      ))}
      {[ours, rival].map((p, k) => {
        if (peers && !k) return null;
        const values = p.dna.map((m, i) => (peers ? peers[i]?.value : m.rate));
        return values.every((v) => v != null) ? (
          <polygon
            key={k}
            points={ring(values as number[])}
            stroke={k ? "#38bdf8" : "#fb7185"}
            strokeWidth="2"
            fill={k ? "#38bdf830" : "#fb718513"}
          />
        ) : null;
      })}
      {labels.map((label, i) => {
        const [x, y] = coord(i, 1.19),
          [a, b] = coord(i, 1),
          r = peers ? peers[i]?.value : rival.dna[i].rate;
        return (
          <g key={label} onClick={() => onSelect(i)}>
            <line
              x1="190"
              y1="150"
              x2={a}
              y2={b}
              stroke="#425875"
              strokeDasharray="2 4"
            />
            {r != null && (
              <circle
                cx={coord(i, r)[0]}
                cy={coord(i, r)[1]}
                r={focus === i ? 6 : 3}
                fill="#38bdf8"
              />
            )}
            <text
              role="button"
              tabIndex={0}
              aria-label={"Inspect " + label}
              onKeyDown={(e) => {
                if (["Enter", " "].includes(e.key)) {
                  e.preventDefault();
                  onSelect(i);
                }
              }}
              pointerEvents="all"
              textAnchor="middle"
              x={x}
              y={y + 5}
              fill={i === focus ? "#38bdf8" : "currentColor"}
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
type Peer = { value: number | null; n: number };
function DNA({
  p,
  o,
  s,
  show,
  self,
}: {
  p: Profile;
  o: Profile;
  s: Scope;
  show: Show;
  self: boolean;
}) {
  const [index, select] = useState(0),
    [peers, setPeers] = useState<Peer[]>(),
    [message, set] = useState("");
  const m = p.dna[index],
    other = o.dna[index];
  async function rank() {
    if (peers) {
      setPeers(undefined);
      return;
    }
    try {
      set("Computing comparable teams…");
      const rows = await request<Peer[]>("/preparation/peers", "POST", s);
      setPeers(rows);
      set("");
    } catch (err) {
      set(String(err));
    }
  }
  return (
    <section className="panel">
      <header>
        <h2>Tactical DNA</h2>
        <button
          className="link push"
          disabled={
            !!s.agent || !!s.player || self || message.startsWith("Computing")
          }
          onClick={rank}
        >
          {peers ? "Raw rates" : "Peer percentiles"}
        </button>
      </header>
      <div className="twins pad">
        <div>
          <TeamRadar
            rival={p}
            ours={o}
            peers={peers}
            onSelect={select}
            focus={index}
          />
          <small>
            {peers ? (
              "Midrank across other teams · never a probability"
            ) : (
              <>
                <span className="blue">{self ? "Our team" : "Subject"}</span> /{" "}
                <span className="rose">{self ? "Opponent" : "Our team"}</span> ·
                raw rates
              </>
            )}
          </small>
          <p role="status">{message}</p>
        </div>
        <div>
          {p.dna.map((v, i) => (
            <button
              className="row"
              key={v.name}
              aria-pressed={i === index}
              onClick={() => select(i)}
            >
              {v.name}
              <strong className="push blue">
                {peers
                  ? peers[i]?.value != null
                    ? Math.round(100 * peers[i].value!) + "th"
                    : "—"
                  : indicator(v.hits, v.total)}
              </strong>
              {!peers && (
                <strong className="rose">
                  {indicator(o.dna[i].hits, o.dna[i].total)}
                </strong>
              )}
            </button>
          ))}
          <p>{m.formula}</p>
          <small>
            {value(m)} · {interval(m)} · {m.strength}{" "}
            {peers &&
              " · " +
                (peers[index]?.n ?? 0) +
                " peers. Requires 30 observations, 3 series and 5 peers."}
          </small>
          <div className="history">
            {m.history.map((r, i) => (
              <button
                key={r.sid}
                disabled={!r.total}
                title={"Series " + (i + 1) + " · " + r.hits + "/" + r.total}
                aria-label={"Series " + (i + 1) + " evidence"}
                onClick={() =>
                  show({
                    name: m.name + " · " + r.hits + "/" + r.total,
                    ids: r.refs.length ? r.refs : r.eligible,
                  })
                }
              >
                <i
                  style={{
                    height: r.total ? (r.hits * 100) / r.total + "%" : 0,
                  }}
                />
              </button>
            ))}
          </div>
          <small>
            Oldest → latest series ·{" "}
            {
              [
                "Check early clearance timing.",
                "Check pre-round cues.",
                "Check for paired opening utility.",
                "Check end-of-round resources.",
                "Review first-contact spacing.",
                "Review long sightlines.",
                "Review outcomes alongside composition.",
              ][index]
            }
          </small>
          <div className="flex">
            <button
              className="link"
              onClick={() =>
                show({
                  name: m.name + " · " + value(m),
                  detail: m.formula,
                  ids: m.refs.length ? m.refs : m.eligible,
                })
              }
            >
              Subject rounds
            </button>
            <button
              className="link"
              onClick={() =>
                show({
                  name: other.name + " · " + value(other),
                  ids: other.refs.length ? other.refs : other.eligible,
                })
              }
            >
              Baseline rounds
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
function Evolution({
  changes,
  w,
  p,
  prior,
  show,
}: {
  w: Workspace;
  p: Profile;
  prior: Profile;
  changes: Data["changes"];
  show: Show;
}) {
  const [mode, view] = useState("Difference");
  const current = roster(w, p),
    earlier = roster(w, prior),
    game = current[0];
  if (!prior.series.length || !game)
    return (
      <section className="panel pad">
        <h2>What changed?</h2>
        <p>
          Insufficient earlier history. Shorten the series window or choose
          another period.
        </p>
      </section>
    );
  const diff = p.dna
    .map((m, i) => ({ m, old: prior.dna[i] }))
    .filter((x) => x.m.total && x.old.total)
    .sort(
      (a, b) =>
        Math.abs(b.m.rate! - b.old.rate!) - Math.abs(a.m.rate! - a.old.rate!),
    );
  const leader = diff[0];
  const names = (a: Profile, b: Profile) =>
    a.players
      .filter((x) => !b.players.some((y) => x.id === y.id))
      .map((x) => x.name)
      .join(", ") || "None observed";
  const brief = (a: Profile) =>
    Object.entries(a).length
      ? Object.entries(a.agents)
          .map(([k, v]) => k + " ×" + v)
          .join(", ")
      : "";
  return (
    <section className="panel">
      <header>
        <h2>What changed?</h2>
        <select
          aria-label="Change map"
          className="push"
          value={mode}
          onChange={(e) => view(e.target.value)}
        >
          <option>Difference</option>
          <option>Before and after</option>
        </select>
      </header>
      <div className="pad stack">
        {leader && (
          <p>
            Largest observed shift · {leader.m.name}{" "}
            {change(leader.old, leader.m)}.{" "}
            {Math.min(leader.old.total, leader.m.total) < 10
              ? "Insufficient evidence."
              : "Potential change for review."}{" "}
            Opponents, sides, patches and agent mix can differ. No causal
            adjustment.
          </p>
        )}
        <div className="twins">
          <div>
            <b>Earlier · {span(prior)}</b>
            <p>{brief(prior)}</p>
            <small>
              Only earlier · {names(prior, p)} ·{" "}
              {indicator(prior.mapped, prior.casts)} mapped
            </small>
          </div>
          <div>
            <b>Recent · {span(p)}</b>
            <p>{brief(p)}</p>
            <small>
              Only recent · {names(p, prior)} · {indicator(p.mapped, p.casts)}{" "}
              mapped
            </small>
          </div>
        </div>
        <div className="twins">
          <div>
            {p.dna.map((m, i) => (
              <div key={m.name} className="row">
                <span>{m.name}</span>
                {[prior.dna[i], m].map((r, k) => (
                  <button
                    className={k ? "blue" : "rose push"}
                    key={k}
                    title={interval(r)}
                    onClick={() =>
                      show({
                        name:
                          (k ? "Recent" : "Earlier") +
                          " · " +
                          m.name +
                          " · " +
                          value(r),
                        ids: r.refs.length ? r.refs : r.eligible,
                        detail: interval(r),
                      })
                    }
                  >
                    {indicator(r.hits, r.total)}
                  </button>
                ))}
                <strong>{change(prior.dna[i], m)}</strong>
              </div>
            ))}
            {changes && (
              <details>
                <summary>Change evidence · series test</summary>
                {changes.map((c, i) => (
                  <p key={i}>
                    {p.dna[i].name} · {c.status}{" "}
                    {c.adjusted != null
                      ? " · adjusted p " + c.adjusted.toFixed(3)
                      : ""}
                  </p>
                ))}
                <small>
                  Permutation of complete series blocks, adjusted for seven
                  comparisons. Assumes exchangeable periods. Different rosters
                  or opponents can invalidate this comparison.
                </small>
              </details>
            )}
            <small>Pink earlier · blue recent · pp = percentage points</small>
            {[prior, p].map((r, i) => (
              <p key={i}>
                {i ? "Recent" : "Earlier"} kill weapons ·{" "}
                {Object.entries(r.weapons)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 4)
                  .map(([name, n]) => name + " " + n)
                  .join(" / ")}
              </p>
            ))}
          </div>
          {mode === "Difference" &&
          ![...earlier, ...current].every((g) => compatible(game, g)) ? (
            <p>
              Coordinate frames differ or are unsupported. Use side by side.
            </p>
          ) : mode === "Difference" ? (
            <Difference
              game={game}
              left={prior.points}
              right={p.points}
              n={Object.keys(prior.rounds).length}
              m={Object.keys(p.rounds).length}
            />
          ) : (
            <div>
              {[prior, p].map((r, i) => (
                <Board
                  key={i}
                  lockMap
                  w={w}
                  heading={i ? "Recent" : "Earlier"}
                  game={i ? game : (earlier[0] ?? game)}
                  points={r.points.filter((x) => x.kind === cast)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
function Personnel({ p, show, w }: { p: Profile; show: Show; w: Workspace }) {
  return (
    <div className="twins">
      <section data-part className="panel opSlot">
        <header>
          <h2>Operator & first contact</h2>
        </header>
        <p>
          Ordered by freeze-end holdings. Opening kills / deaths refer to the
          first opposing kill. Purchases, saves and transfers are unknown.
        </p>
        {p.players.map((a) => (
          <div className="row" key={a.id}>
            <span>
              {distinct(
                roster(w, p).flatMap((g) =>
                  g.roster
                    .filter((pl) => pl.team === p.team && pl.pid === a.id)
                    .map((pl) => pl.agent),
                ),
              ).map((n) => (
                <Agent name={n} key={n} size={20} />
              ))}{" "}
              {a.name} <small>#{a.id}</small>
            </span>
            <button
              className="push blue"
              onClick={() =>
                show({ name: "Operator presence · " + a.name, ids: a.held })
              }
            >
              {a.held.length}/{a.known || "—"} held
            </button>
            <button
              onClick={() =>
                show({
                  name: "Opener · " + a.name,
                  ids: [...a.openings, ...a.deaths],
                })
              }
            >
              {a.openings.length} K / {a.deaths.length} D
            </button>
            <button
              onClick={() =>
                show({ name: "Operator kills", ids: uniq(a.operator_kills) })
              }
            >
              {a.operator_kills.length} OP kills
            </button>
          </div>
        ))}
        {p.economy.map((m, i) => (
          <button
            key={i}
            className="row"
            onClick={() =>
              show({
                name: "Operator by loadout",
                ids: m.refs.length ? m.refs : m.eligible,
              })
            }
          >
            Loadout {i ? "≥" : "<"} {p.median}{" "}
            <strong className="push">{value(m)}</strong>
          </button>
        ))}
      </section>
      <section data-part className="panel utilSlot">
        <header>
          <h2>Utility breakdown</h2>
          <strong className="push">
            {indicator(p.mapped, p.casts)} located
          </strong>
        </header>
        <div className="flex pad">
          {["buy", "early", "mid", "late"].map((b) => (
            <button
              key={b}
              className="btn"
              onClick={() =>
                show({
                  name: b + " casts",
                  ids: uniq(
                    p.points
                      .filter((x) => x.kind === cast && band(x) === b)
                      .map((x) => x.rid),
                  ),
                })
              }
            >
              {title(b)} {p.timing[b] || 0}
            </button>
          ))}
        </div>
        <div className="scroll">
          {Object.entries(p.abilities)
            .sort((a, b) => b[1].length - a[1].length)
            .map(([name, ids]) => (
              <button
                className="row"
                key={name}
                onClick={() =>
                  show({
                    name: title(name),
                    ids: uniq(ids),
                    events: p.points
                      .filter((x) => x.kind === cast && x.target === name)
                      .map((x) => x.eid),
                  })
                }
              >
                <Skill target={name} /> {skillName(name)}
                <span className="push">
                  {ids.length} casts · {uniq(ids).length} rounds
                </span>
              </button>
            ))}
        </div>
      </section>
    </div>
  );
}
const band = (e: Point) =>
  e.sec < 0 ? "buy" : e.sec < 20 ? "early" : e.sec < 60 ? "mid" : "late";
function tactics(f: Finding, self: boolean) {
  return self
    ? {
        action: "Confirm whether this repetition is intentional.",
        alternative: "Rehearse a second opening from the same composition.",
        risk: "Changing a successful routine can weaken coordination.",
        drill:
          "Run the usual setup and a variation, then review opening outcomes.",
      }
    : f;
}

function strategy(f: Finding, self: boolean, other: Profile, s: Scope) {
  const base = tactics(f, self);
  if (self) return base;
  // The report already writes this advice from the ability, side and position.
  if (f.peer) return base;
  const m = other.dna[4];
  const side = f.side === "defender" ? "attack" : "defend";
  const context =
    m.total >= 10 && !s.side
      ? m.hits * 2 < m.total
        ? "Prioritize a paired peek with trade support."
        : "Compare a guarded opening with a faster first contact."
      : "Review the opposite side before committing to a timing.";
  const cue =
    f.median == null
      ? "freeze end"
      : f.median < 0
        ? "the buy phase"
        : Math.round(f.median) + " s after freeze end";
  return {
    ...base,
    action:
      title(s.map) +
      " · " +
      side +
      " against " +
      agentName(f.agent) +
      ". " +
      base.action,
    drill: "Use " + cue + " as the review cue. " + base.drill + " " + context,
  };
}
function Practice({
  tasks,
  save,
  w,
  show,
  bookmarks,
}: {
  tasks: Task[];
  save: (t: Task) => void;
  w: Workspace;
  show: Show;
  bookmarks: boolean;
}) {
  const [map, maps] = useState(""),
    [subject, subjects] = useState("");
  const notes = useData<Record<string, S["Note"]>>("/notes");
  const [budget, budgetSet] = useState(60);
  const items = tasks
    .filter(
      (t) =>
        (!map || t.finding.map === map) &&
        (!subject || subject === t.finding.team_id),
    )
    .filter((t) => (bookmarks ? t.star : !!t.status))
    .sort((a, b) => a.priority.localeCompare(b.priority));
  const session = schedule(items, budget);
  const duration = session.reduce((a, x) => a + x.duration, 0);
  const target =
    "Call the cue and complete the response in three consecutive repetitions.";
  return (
    <div className="stack">
      {!bookmarks && items.length > 0 && (
        <section className="panel pad stack">
          <h2>Session builder · {duration} min scheduled</h2>
          <div className="flex">
            {[30, 60, 90].map((v) => (
              <button className="btn" key={v} onClick={() => budgetSet(v)}>
                {v} min
              </button>
            ))}
            <label>
              Custom minutes{" "}
              <input
                type="number"
                min="1"
                max="480"
                value={budget || ""}
                onChange={(e) => budgetSet(+e.target.value)}
              />
            </label>
          </div>
          <p>
            Unfinished drills in priority order. Only whole drills that fit are
            included.
          </p>
          {session.length === 0 && <p>No eligible drill fits this duration.</p>}
          {session.map(({ task: t, duration: d }, i) => (
            <details key={t.finding.pattern_id}>
              <summary>
                {i + 1}. {title(t.finding.map)} · {t.finding.title} · {d} min
              </summary>
              <p>
                {t.assigned || "Entry and support"} · Watch the evidence
                together, rehearse the cue, then vary timing.
              </p>
              <p>{t.instructions || t.finding.drill}</p>
              <p>Alternative · {t.finding.alternative}</p>
              <p>Check · {t.objective || target}</p>
            </details>
          ))}
          <button
            className="btn"
            disabled={!session.length}
            onClick={() => {
              const text = session
                .map(({ task: t, duration: d }, i) =>
                  [
                    i +
                      1 +
                      ". " +
                      t.finding.map +
                      " · " +
                      d +
                      " min · " +
                      t.finding.title,
                    t.assigned || "Entry and support",
                    t.instructions || t.finding.drill,
                    t.finding.alternative,
                    t.objective || target,
                    t.note,
                    "Rounds " + t.finding.refs.join(", "),
                  ].join("\n"),
                )
                .join("\n\n");
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([text], { type: "text/plain" }),
              );
              a.download = "private-practice.txt";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }}
          >
            Export session locally
          </button>
        </section>
      )}
      {!!tasks.length && (
        <div className="flex filters">
          <Select
            name="Practice map"
            value={map}
            options={distinct(tasks.map((t) => t.finding.map))}
            empty="All maps"
            change={maps}
          />
          <Select
            name="Scouted team"
            value={subject}
            options={Object.fromEntries(
              tasks.map((t) => [
                t.finding.team_id,
                w.c.games.find((g) => g.teams[t.finding.team_id])?.teams[
                  t.finding.team_id
                ] || t.finding.team_id,
              ]),
            )}
            empty="All teams"
            change={subjects}
          />
        </div>
      )}
      {bookmarks && (
        <section className="panel">
          <header>
            <h2>Round bookmarks</h2>
          </header>
          {notes.data ? (
            <RoundList
              w={w}
              refs={Object.keys(notes.data).filter(
                (id) => notes.data?.[id].bookmarked,
              )}
            />
          ) : (
            <p>{notes.error || "Reading notes…"}</p>
          )}
        </section>
      )}
      {!items.length && (
        <Empty>
          {bookmarks
            ? "Bookmark findings from a preparation."
            : "Add a drill from a tactical finding to build your practice queue."}
          <button className="link" onClick={() => w.go("match-preparation")}>
            Match preparation
          </button>
        </Empty>
      )}
      {items.map((t) => (
        <section className="panel pad stack" key={t.finding.pattern_id}>
          <h2>
            {t.name} · {title(t.finding.map)} · {agentName(t.finding.agent)} ·{" "}
            {w.names[t.finding.player]}
          </h2>
          <p>
            {t.finding.title} · {value(t.finding)} · {t.finding.location}
          </p>
          <b>{t.finding.action}</b>
          <p>{t.instructions || t.finding.drill}</p>
          {!bookmarks && (
            <details>
              <summary>Edit assignment</summary>
              <div className="stack">
                <label>
                  Players or roles{" "}
                  <input
                    value={t.assigned ?? "Entry and support"}
                    onChange={(e) => save({ ...t, assigned: e.target.value })}
                  />
                </label>
                <label>
                  Drill minutes{" "}
                  <input
                    type="number"
                    min={1}
                    max={480}
                    value={t.minutes === 0 ? "" : (t.minutes ?? 15)}
                    onChange={(e) => save({ ...t, minutes: +e.target.value })}
                  />
                </label>
                <label>
                  Rehearsal{" "}
                  <textarea
                    value={t.instructions ?? t.finding.drill}
                    onChange={(e) =>
                      save({ ...t, instructions: e.target.value })
                    }
                  />
                </label>
                <label>
                  Success check{" "}
                  <textarea
                    value={t.objective ?? target}
                    onChange={(e) => save({ ...t, objective: e.target.value })}
                  />
                </label>
              </div>
            </details>
          )}
          <div className="flex">
            <select
              aria-label="Practice status"
              value={t.status}
              onChange={(e) => save({ ...t, status: e.target.value })}
            >
              <option value="">No drill</option>
              {["To review", "Planned", "Practicing", "Completed"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select
              aria-label="Priority"
              value={t.priority}
              onChange={(e) => save({ ...t, priority: e.target.value })}
            >
              <option>1 · High</option>
              <option>2 · Normal</option>
              <option>3 · Low</option>
            </select>
            <button
              className="link"
              onClick={() =>
                show({
                  name: t.finding.title,
                  ids: t.finding.refs,
                  events: t.finding.events,
                })
              }
            >
              Review evidence
            </button>
            <button
              className="btn"
              onClick={() => save({ ...t, star: !t.star })}
            >
              {t.star ? "Unbookmark" : "Bookmark"}
            </button>
          </div>
          <textarea
            aria-label="Practice notes"
            value={t.note}
            onChange={(e) => save({ ...t, note: e.target.value })}
          />
        </section>
      ))}
    </div>
  );
}
function Paper({
  capture,
  tasks,
  report,
  w,
  brief,
  self,
}: {
  capture: string;
  tasks: Record<string, Task>;
  report: Report;
  w: Workspace;
  brief: boolean;
  self: boolean;
}) {
  const { data, scope, note } = report,
    p = self ? data.ours : data.rival,
    o = self ? data.rival : data.ours,
    q = top(p, tasks);
  return (
    <div className="paper">
      <h1>{report.name}</h1>
      <p>
        {span(p)} · {scope.tournament || "All events"} ·{" "}
        {scope.side || "Both sides"} · {p.series.length} series ·{" "}
        {Object.keys(p.rounds).length} rounds · {p.mapped}/{p.casts} located
        casts · minimum {scope.minimum}
        {scope.patch && " · patch " + scope.patch}
        {(scope.player || scope.agent) &&
          " · opponent selection " +
            [
              scope.player && (w.names[scope.player] || scope.player),
              scope.agent,
            ]
              .filter(Boolean)
              .join(" / ")}
      </p>
      <h2>
        {brief ? "Executive briefing" : "Analytical preparation"} ·{" "}
        {self ? "Self review" : "Opponent focus"}
      </h2>
      <p>
        Opening win · {value(p.dna[4])} / Operator presence · {value(p.dna[5])}{" "}
        / Round wins · {value(p.dna[6])}
      </p>
      <div className="paperDNA">
        <TeamRadar rival={p} ours={o} focus={0} onSelect={() => {}} />
        <div>
          <b>DNA · Subject / comparison</b>
          {p.dna.map((m, i) => (
            <p key={i}>
              {m.name} · {value(m)} / {value(o.dna[i])}
            </p>
          ))}
        </div>
      </div>
      <div>
        {Object.keys(p.agents).map((n) => (
          <Agent key={n} name={n} size={22} eager />
        ))}{" "}
        · Agents across selected maps
      </div>
      <h2>Review & practice</h2>
      {!q.length && <p>No patterns clear the threshold.</p>}
      {q.slice(0, brief ? 3 : 5).map((f) => (
        <article key={f.pattern_id}>
          <b>
            <Agent name={f.agent} eager size={18} /> {w.names[f.player]} ·{" "}
            {agentName(f.agent)} · {f.side} · {f.title} · {spot(f)} · {value(f)}
            {f.peer?.rate != null &&
              ` against ${Math.round(f.peer.rate * 100)}% for other teams`}
          </b>
          <p>
            □{" "}
            {doubtful(f) && !self
              ? f.alternative
              : strategy(f, self, o, scope).action}{" "}
            {tasks[f.pattern_id]?.instructions ||
              strategy(f, self, o, scope).drill}{" "}
            {f.answer &&
              !self &&
              `Our option · ${f.answer.name}, ${f.answer.skill} (${f.answer.hits}/${f.answer.total})`}{" "}
            · {f.status ?? f.strength}
            {f.basis && !self ? " · " + f.basis : ""} ·{" "}
            {p.rounds[f.refs[0]].date} · {f.refs[0]}
          </p>
          {!brief && (
            <p>
              {tasks[f.pattern_id]?.status &&
                [
                  tasks[f.pattern_id].status,
                  tasks[f.pattern_id].assigned,
                  (tasks[f.pattern_id].minutes ?? 15) + " min",
                  tasks[f.pattern_id].objective,
                ]
                  .filter(Boolean)
                  .join(" · ") + " · "}
              {f.reason} · {interval(f)} · Later {value(f.validation)}.{" "}
              {f.interpretation} Alternative · {tactics(f, self).alternative}{" "}
              Risk · {tactics(f, self).risk}
            </p>
          )}
        </article>
      ))}
      <p>
        Utility ·{" "}
        {Object.entries(p.abilities)
          .sort((a, b) => b[1].length - a[1].length)
          .slice(0, 5)
          .map(([n, r]) => (
            <span key={n}>
              {" "}
              <Skill target={n} eager /> {skillName(n)} ×{r.length}{" "}
            </span>
          ))}
      </p>
      <p>
        Operator holders ·{" "}
        {p.players
          .slice(0, 3)
          .map((a) => a.name + " " + a.held.length + "/" + a.known)
          .join(" / ")}{" "}
        ·{" "}
        {report.scout?.[self ? "ours" : "rival"].everywhere.holders
          .slice(0, 1)
          .map((h) => "All maps · " + readSetup(h, "defender"))}
      </p>
      {!self && (
        <p>
          Earlier → recent ·{" "}
          {p.dna
            .map((m, i) => m.name + " " + change(data.past.dna[i], m))
            .join(" / ")}
        </p>
      )}
      {!brief && (
        <>
          {capture && (
            <figure style={{ breakInside: "avoid", margin: "10pt 0" }}>
              <h2>Map view · {title(scope.map)}</h2>

              <img
                alt="Map and visible coaching annotations"
                style={{
                  width: "100%",
                  maxHeight: "265pt",
                  objectFit: "contain",
                  background: "#171719",
                }}
                src={capture}
              />
              <figcaption>
                Current map view · reference geometry may differ by patch ·
                caster origins interpolated · drawings are coach instructions.
              </figcaption>
            </figure>
          )}
          {report.scout && (
            <>
              <h2>Round situations</h2>
              {report.scout[self ? "ours" : "rival"].situations
                .filter((m) => m.total)
                .map((m) => (
                  <p key={m.name}>
                    {m.name} · won {m.hits}/{m.total}
                    {m.peer != null &&
                      ` · other teams ${Math.round(m.peer * 100)}%`}
                  </p>
                ))}
            </>
          )}
          <h2>Player review</h2>
          {p.players.map((a) => (
            <p key={a.id}>
              {a.name} · {a.rounds} rounds · {a.casts} casts ·{" "}
              {a.openings.length} opening kills · {a.deaths.length} opening
              deaths
            </p>
          ))}
          {p.dna.map((m) => (
            <p key={m.name}>
              {m.formula} {interval(m)}
            </p>
          ))}
        </>
      )}
      <h2>Coach notes</h2>
      <p>
        {brief ? note.slice(0, 210) + (note.length > 210 ? "…" : "") : note}
      </p>
      <p>
        Private · GRID historical feed · {data.version} · distinct rounds, 5 m
        radius, series bootstrap where supported. Exploratory only. Cast origins
        are interpolated. Purchases, exact landings and future tactics are
        unknown.
      </p>
    </div>
  );
}
function Status({ w }: { w: Workspace }) {
  const c = w.c.coverage;
  return (
    <>
      <Dataset />
      <MapHealth w={w} />
      <AgentHealth w={w} />
      <Forecast />
      <section className="panel pad stack">
        <h2>Data quality · prep-3.0</h2>
        <p>
          {Object.values(c.quality).reduce((a, b) => a + b, 0) -
            (c.quality.ok || 0)}{" "}
          casts without usable origins · {c.inventory_missing} missing
          inventories · {c.excluded} excluded game IDs.
        </p>
        <p>
          Invalid event counts and unknown event classifications are unavailable
          in the audit schema. Unresolved active identities exclude the game.
          Raw unresolved identity counts are unavailable. No purchase or landing
          feed.
        </p>
        <p>Maps · {distinct(w.c.games.map((g) => g.map)).join(", ")}</p>
        <details>
          <summary>Represented competitions</summary>
          {distinct(w.c.games.map((g) => g.tournament)).map((x) => (
            <p key={x}>{x}</p>
          ))}
        </details>
        <details>
          <summary>Source event types and counts</summary>
          {Object.entries(c.types).map(([x, n]) => (
            <p key={x}>
              {x} · {n}
            </p>
          ))}
        </details>
      </section>
    </>
  );
}
export default function Prep({
  w,
  section,
  profileId,
}: {
  w: Workspace;
  section: string;
  profileId?: string;
}) {
  const teams = Object.fromEntries(
    [...w.c.games].reverse().flatMap((g) => Object.entries(g.teams)),
  );
  const self = section === "self-scouting",
    team =
      profileId && teams[profileId]
        ? Object.keys(teams).find(
            (k) => k !== profileId && teams[k] === "Cloud9",
          ) || Object.keys(teams).find((k) => k !== profileId)!
        : w.f.team;
  const opponent =
    profileId ||
    w.f.opponent ||
    Object.keys(teams).find((k) => teams[k] === "Sentinels" && k !== team) ||
    Object.keys(teams).find((k) => k !== team) ||
    "";
  const mapsFor = (t: string) =>
    distinct(w.c.games.filter((g) => t in g.teams).map((g) => g.map));
  const defaults: Scope = {
    team,
    opponent,
    map:
      w.f.map ||
      (mapsFor(opponent).includes("lotus") ? "lotus" : mapsFor(opponent)[0]),
    side: w.f.side || "",
    recent: 10,
    minimum: new URLSearchParams(location.search).get("tour") === "1" ? 3 : 10,
    tournament: w.f.tournament || "",
    since: w.f.since || undefined,
    until: w.f.until || undefined,
    player: "",
    agent: "",
    patch: w.f.patch || "",
    previous_start: undefined,
    previous_end: undefined,
    previous_event: "",
    previous_patch: "",
  };
  const [s, set] = useState<Scope>(() => {
    const encoded = new URLSearchParams(location.search).get("prep");
    if (encoded && !profileId)
      try {
        const stored = JSON.parse(encoded);
        if (
          typeof stored === "object" &&
          stored &&
          Object.keys(stored).every(
            (k) =>
              Object.hasOwn(defaults, k) &&
              typeof stored[k] ===
                (["minimum", "recent"].includes(k) ? "number" : "string"),
          ) &&
          teams[stored.team] &&
          teams[stored.opponent] &&
          stored.map
        )
          return { ...defaults, ...stored };
      } catch {}
    const old = read<Scope | null>("prep-scope", null);
    return old &&
      !profileId &&
      old.team === team &&
      (!w.f.map || w.f.map === old.map) &&
      (!w.f.opponent || old.opponent === w.f.opponent)
      ? old
      : defaults;
  });
  const [report, open] = useState<Report | undefined>(() =>
    JSON.stringify(latest?.scope) === JSON.stringify(s) ? latest : undefined,
  );
  const [saved, list] = useState<SavedBrief[]>([]),
    [tasks, assign] = useState<Record<string, Task>>(() => read(reviewKey, {})),
    [proof, show] = useState<Proof>(),
    [message, status] = useState(""),
    [busy, wait] = useState(false),
    [capture, snap] = useState(""),
    [meeting, present] = useState(false),
    [brief, short] = useState(false),
    [counting, count] = useState(false),
    [view, look] = useState<ViewId>(() => start(section));
  const panels = useRef<Promise<unknown>>(Promise.resolve());
  const ctrl = useRef<AbortController | null>(null);
  const restoreFromList = useEffectEvent((id: string) => {
    if (!ctrl.current) void reopen(id);
  });
  useEffect(() => {
    storeReport()
      .then((rows) => {
        list(rows);
        const id = sessionStorage.getItem("openBrief");
        if (id) {
          sessionStorage.removeItem("openBrief");
          restoreFromList(id);
        }
      })
      .catch(() => status("Local history unavailable."));
    return () => ctrl.current?.abort();
  }, []);
  useEffect(() => {
    if (!["data-status", "practice-planner", "bookmarks"].includes(section)) {
      const url = new URL(location.href);
      url.searchParams.set("prep", JSON.stringify(s));
      if (url.href !== location.href) history.replaceState(null, "", url.href);
    }
  }, [s, section]);
  const mode = useRef(section);
  useEffect(() => {
    if (mode.current !== section) look(start(section));
    mode.current = section;
  }, [section]);
  const reportable =
    !["data-status", "practice-planner", "bookmarks"].includes(section) &&
    !!s.map &&
    s.team !== s.opponent &&
    !!teams[s.team] &&
    !!teams[s.opponent] &&
    // Dates are typed one at a time, so wait for the click before judging them.
    ![s.since, s.until, s.previous_start, s.previous_end].some(Boolean) &&
    !s.previous_event &&
    !s.previous_patch;
  useEffect(() => {
    if (!reportable || report || busy) return;
    const wait = setTimeout(() => void prepare(s), 400);
    return () => clearTimeout(wait);
  }, [s, reportable, report, busy]);
  const own = self ? s.team : s.opponent;
  const subset = w.c.games.filter((g) => own in g.teams && g.map === s.map);
  const people = subset.flatMap((g) => g.roster).filter((p) => p.team === own);
  const players = Object.fromEntries(
    people.map((p) => [p.pid, p.name + " · " + p.pid]),
  );
  const tournaments = distinct(w.c.games.map((g) => g.tournament)),
    patches = distinct(w.c.games.map((g) => g.patch));
  function update(patch: Partial<Scope>, replace = false) {
    ctrl.current?.abort();
    wait(false);
    status("");
    open(undefined);
    const next = replace ? { ...defaults, ...patch } : { ...s, ...patch };
    set(next);
    try {
      workspaceStorage().setItem("prep-scope", JSON.stringify(next));
    } catch {
      status("Browser storage unavailable");
    }
  }
  async function reopen(id: string) {
    if (!id) return;
    ctrl.current?.abort();
    const abort = new AbortController();
    ctrl.current = abort;
    status("");
    wait(true);
    try {
      const doc = await loadReport(id);
      if (abort.signal.aborted) return;
      if (!doc) throw new Error("Missing preparation");
      update(doc.scope, true);
      latest = doc;
      open(doc);
      status("Saved snapshot · " + doc.id.slice(0, 10));
    } catch {
      if (!abort.signal.aborted) {
        wait(false);
        status("Unable to open this saved preparation.");
      }
    }
  }
  async function generate() {
    ctrl.current?.abort();
    const abort = new AbortController();
    ctrl.current = abort;
    wait(true);
    status("");
    open(undefined);
    try {
      const wanted = prepare(s);
      // One use each, so Regenerate always reads the current import.
      ready.delete(JSON.stringify(s));
      const data = await wanted.data;
      if (abort.signal.aborted) return;
      for (const p of [data.rival, data.ours])
        if (![...p.dna, ...p.findings].every((m) => verifiedRate(m, p)))
          throw new Error(
            "A count did not match its rounds. Nothing is shown. Check the import.",
          );
      const doc: Report = {
        data,
        scope: s,
        id: new Date().toISOString(),
        name: teams[s.team] + " vs " + teams[s.opponent] + " · " + title(s.map),
        note: report?.note || "",
      };
      latest = doc;
      open(doc);
      // Findings are readable while the Operator and situation panels are counted.
      count(true);
      panels.current = wanted.scout
        .then(
          (scout) => {
            if (latest?.id !== doc.id) return;
            latest = { ...latest, scout };
            open(latest);
          },
          () => {
            if (latest?.id === doc.id)
              status(
                "Operator and situation panels could not load. Regenerate the report to retry.",
              );
          },
        )
        .finally(() => {
          if (!abort.signal.aborted) count(false);
        });
      try {
        workspaceStorage().setItem("prep-scope", JSON.stringify(s));
      } catch {
        status("Cannot persist filters");
      }
    } catch (e) {
      if (!abort.signal.aborted) status(String(e));
    } finally {
      if (!abort.signal.aborted) wait(false);
    }
  }
  function save(t: Task) {
    const next = { ...tasks, [t.finding.pattern_id]: t };
    try {
      workspaceStorage().setItem(reviewKey, JSON.stringify(next));
      assign(next);
    } catch {
      status("Storage full. Changes could not be saved.");
    }
  }
  async function archive() {
    await panels.current;
    if (!latest) return;
    try {
      list(await storeReport(latest));
      status("Preparation saved locally");
    } catch {
      status("Save failed. Check browser storage.");
    }
  }
  async function print(one: boolean) {
    await panels.current;
    const back = view;
    if (!one) flushSync(() => look("map"));
    const canvas = document.querySelector<HTMLCanvasElement>(".pitch canvas");
    if (!one && canvas) {
      for (
        let i = 0;
        i < 100 && (!canvas.dataset.plan || canvas.dataset.plan === "loading");
        i++
      )
        await new Promise((r) => setTimeout(r, 30));
      if (
        !canvas.isConnected ||
        !canvas.dataset.plan ||
        canvas.dataset.plan === "loading"
      ) {
        status("Map still loading. Retry full PDF.");
        return;
      }
    }
    snap(!one && canvas ? canvas.toDataURL() : "");
    look(back);
    short(one);
    await printReady(".paper");
  }
  const drawer = proof && (
    <Modal heading={proof.name} close={() => show(undefined)}>
      <p className="pad">
        {proof.detail ||
          "Historical GRID evidence · " +
            proof.ids.length +
            " supporting rounds"}
      </p>
      <InspectRounds
        key={proof.name + proof.ids[0] + proof.pair}
        w={w}
        refs={proof.ids}
        events={proof.events}
        beside={proof.pair}
      />
      <Similar key={proof.ids[0]} w={w} scope={s} ids={proof.ids} show={show} />
      <RoundList w={w} refs={proof.ids} />
    </Modal>
  );
  if (section === "data-status") return <Status w={w} />;
  if (["practice-planner", "bookmarks"].includes(section))
    return (
      <>
        {message}
        <Practice
          w={w}
          tasks={Object.values(tasks)}
          save={save}
          bookmarks={section === "bookmarks"}
          show={show}
        />
        {drawer}
      </>
    );
  const p = report && (self ? report.data.ours : report.data.rival);
  const sample = subset.filter(
    (g) =>
      (!s.since || g.date >= s.since) &&
      (!s.until || g.date <= s.until) &&
      (!s.tournament || g.tournament === s.tournament) &&
      (!s.patch || g.patch === s.patch) &&
      (self ||
        g.roster.some(
          (a) =>
            a.team === own &&
            (!s.player || a.pid === s.player) &&
            (!s.agent || a.agent === s.agent),
        )),
  );
  // The Game Changers matchup has the most recent Cloud9 history. Fall back when it is not imported.
  const demo = [
    ["Cloud9 GC", "FlyQuest Red", "haven"],
    ["Cloud9", "Sentinels", "lotus"],
  ]
    .map(([a, b, map]) => ({
      home: Object.keys(teams).find((id) => teams[id] === a),
      away: Object.keys(teams).find((id) => teams[id] === b),
      map,
    }))
    .find(
      (d) =>
        d.home &&
        d.away &&
        w.c.games.some((g) => g.map === d.map && d.away! in g.teams),
    );
  const noSubject =
    !s.opponent ||
    !teams[s.opponent] ||
    !teams[s.team] ||
    s.team === s.opponent;
  return (
    <div className={"prep stack" + (meeting ? " meeting" : "")}>
      <div className="toolbar stack panel pad">
        <div className="flex">
          <span className="eyebrow">PRE-MATCH / HISTORICAL</span>
          {saved.length > 0 && (
            <select
              aria-label="Saved preparations"
              value=""
              onChange={(e) => void reopen(e.target.value)}
            >
              <option value="">Saved preparations ({saved.length})</option>
              {saved.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {new Date(r.id).toLocaleString()}
                </option>
              ))}
            </select>
          )}
          <button
            className="primary push"
            disabled={busy || noSubject || !s.map}
            onClick={generate}
          >
            <ScanLine size={17} />
            {self
              ? "Analyze Our Predictability"
              : report
                ? "Regenerate report"
                : "Generate Match Preparation"}
          </button>
        </div>
        <div className="flex">
          <Select
            name="Our team"
            value={s.team}
            options={teams}
            change={(team) => update({ team })}
          />
          <span className="muted">vs</span>
          <Select
            name="Preparation opponent"
            value={s.opponent}
            options={teams}
            change={(opponent) => update({ opponent, player: "", agent: "" })}
          />
          <Select
            name="Preparation map"
            value={s.map}
            options={distinct(w.c.games.map((g) => g.map))}
            change={(map) => update({ map, player: "", agent: "" })}
          />
          <Select
            name="Recent series"
            value={s.recent}
            options={{
              5: "Last 5",
              10: "Last 10",
              15: "Last 15",
              20: "Last 20",
              30: "Last 30",
              0: "All eligible",
            }}
            change={(v) => update({ recent: +v })}
          />
          <button className="btn" onClick={() => update(defaults)}>
            Reset
          </button>
        </div>
        <details>
          <summary>
            Advanced filters · Dates, competition, composition & evidence
            threshold
          </summary>
          <div className="flex">
            <Select
              name="Preparation side"
              value={s.side}
              empty="Both sides"
              options={{ attacker: "Attack", defender: "Defense" }}
              change={(side) => update({ side })}
            />
            <Select
              name="Competition"
              value={s.tournament}
              empty="Any competition"
              options={tournaments}
              change={(tournament) => update({ tournament })}
            />
            <Select
              name="Patch"
              value={s.patch}
              empty="Any patch"
              options={patches}
              change={(patch) => update({ patch })}
            />
            {!self && (
              <>
                <Select
                  name="Opponent player"
                  options={players}
                  empty="All opponent players"
                  value={s.player}
                  change={(player) => update({ player })}
                />
                <Select
                  name="Opponent agent"
                  options={options(
                    distinct(people.map((p) => p.agent)),
                    agentName,
                  )}
                  empty="All agents"
                  value={s.agent}
                  change={(agent) => update({ agent })}
                />
              </>
            )}
            <Select
              name="Minimum evidence"
              value={s.minimum}
              options={{
                3: "3 · Limited",
                10: "10 rounds",
                20: "20 rounds",
                30: "30 rounds",
                50: "50 rounds",
              }}
              change={(v) => update({ minimum: +v })}
            />
            {(
              ["since", "until", "previous_start", "previous_end"] as const
            ).map((k) => (
              <label key={k}>
                {title(k.replace("_", " "))}
                <input
                  type="date"
                  value={s[k] || ""}
                  onChange={(e) => update({ [k]: e.target.value || undefined })}
                />
              </label>
            ))}
            <Select
              name="Earlier event"
              options={tournaments}
              empty="Earlier competition"
              value={s.previous_event}
              change={(previous_event) => update({ previous_event })}
            />
            <Select
              name="Earlier patch"
              options={patches}
              empty="Earlier patch"
              value={s.previous_patch}
              change={(previous_patch) => update({ previous_patch })}
            />
          </div>
          <p>
            By default the prior window uses the preceding eligible series.
            Explicit earlier periods must end before the current window. Player
            and agent filters narrow only the opponent.
          </p>
        </details>
        <p>
          {Math.min(
            s.recent || Infinity,
            new Set(sample.map((g) => g.sid)).size,
          )}{" "}
          matching series before round filters · Latest{" "}
          {sample[0]?.date || "unavailable"} · {s.side || "Both sides"} ·{" "}
          {s.recent ? "Last " + s.recent : "All eligible"}
        </p>
        {noSubject && <p role="alert">Choose two different available teams.</p>}
        {message && <p role="status">{message}</p>}
      </div>
      {busy ? (
        <div role="status" className="panel pad stack">
          <b>Analyzing history, utility, weapons and team differences…</b>
          <progress aria-label="Collecting evidence and preparing recommendations" />
        </div>
      ) : !p || !report ? (
        <div
          className="stage panel"
          style={{
            backgroundImage: reference(s.map)?.minimap?.url
              ? "linear-gradient(90deg,#151517 28%,#151517b0),url(" +
                reference(s.map)?.minimap.url +
                ")"
              : "none",
          }}
        >
          <div>
            <span className="eyebrow">SCOUT / DISCOVER / PREPARE</span>
            <h2>
              {teams[own] || "Select a team"} on {title(s.map || "a map")}
            </h2>
            <p>
              {subset.length} imported games before filters · Build a match plan
              from independent team histories. Review specific rounds before
              committing to a counter.
            </p>
            {demo && section === "match-preparation" && (
              <button
                className="btn"
                onClick={() => {
                  update(
                    {
                      ...defaults,
                      team: demo.home!,
                      opponent: demo.away!,
                      map: demo.map,
                      side: "",
                      since: undefined,
                      until: undefined,
                      patch: "",
                      tournament: "",
                    },
                    true,
                  );
                  status(
                    "Demo filters ready. Generate to analyze the current import.",
                  );
                }}
              >
                Load demonstration workspace
              </button>
            )}
          </div>
        </div>
      ) : !p.series.length ? (
        <Empty>
          No eligible rounds for this selection. Widen the dates, change map or
          clear the player filter.
        </Empty>
      ) : (
        <>
          <div className="flex actions">
            <h2>{report.name}</h2>
            <details>
              <summary>Manage preparation</summary>
              <input
                aria-label="Preparation title"
                value={report.name}
                onChange={(e) => {
                  latest = { ...report, name: e.target.value };
                  open(latest);
                }}
              />
              <button
                className="btn"
                onClick={async () => {
                  const copy = {
                    ...report,
                    id: new Date().toISOString(),
                    name: report.name + " · Copy",
                  };
                  try {
                    list(await storeReport(copy));
                    latest = copy;
                    open(copy);
                    status("Copy saved locally");
                  } catch {
                    status("Copy failed. Check browser storage.");
                  }
                }}
              >
                Duplicate preparation
              </button>
            </details>
            <button className="btn push" onClick={archive}>
              <Save />
              Save preparation
            </button>
            <button className="btn" onClick={() => print(true)}>
              One-page PDF
            </button>
            <button className="btn" onClick={() => print(false)}>
              <Download />
              Full PDF
            </button>
            <button className="btn" onClick={() => present(!meeting)}>
              <Presentation />
              {meeting ? "Exit meeting" : "Present"}
            </button>
          </div>
          <Results
            keep={(text) => {
              latest = {
                ...report,
                note: [report.note, text].filter(Boolean).join("\n"),
              };
              open(latest);
              status("Save preparation to keep notes");
            }}
            key={report.id + section}
            {...{
              w,
              report,
              p,
              self,
              tasks,
              show,
              save,
              section,
              meeting,
              present,
              view,
              look,
              counting,
            }}
          />
          <label className="stack coachText">
            Coach notes
            <textarea
              aria-label="Preparation notes"
              value={report.note}
              onChange={(e) => {
                latest = { ...report, note: e.target.value };
                open(latest);
                status("Save preparation to keep notes");
              }}
            />
          </label>
          <Paper
            capture={capture}
            tasks={tasks}
            report={report}
            w={w}
            brief={brief}
            self={self}
          />
        </>
      )}
      {drawer}
    </div>
  );
}

function Guide({
  meeting,
  present,
  self,
}: {
  meeting: boolean;
  present: (v: boolean) => void;
  self: boolean;
}) {
  const [step, set] = useState(0);
  const parts = [
    ["Overview", ".synopsis"],
    ["Profile", ".dnaSlot"],
    ["Priorities", ".queue"],
    ["Utility", ".utilSlot"],
    ["Operator", ".opSlot"],
    ...(self ? [] : [["Changes", ".evoSlot"]]),
    ["Evidence", ".roundSlot"],
    ["Team comparison", ".compareSlot"],
    ...(self ? [] : [["Team call sheet", ".planSlot"]]),
  ];
  function visit(i: number) {
    set(i);
    document
      .querySelector(".findings " + parts[i][1])
      ?.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    if (!meeting) return;
    function key(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open],.board.full") ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === "Escape") present(false);
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        visit(
          (step + (e.key === "ArrowRight" ? 1 : -1) + parts.length) %
            parts.length,
        );
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div className="sections">
      {parts.map(([name], i) =>
        !meeting && [1, 2, 5, 6].includes(i) && !self ? null : (
          <button key={name} aria-pressed={step === i} onClick={() => visit(i)}>
            {name}
          </button>
        ),
      )}
      {meeting && <button onClick={() => present(false)}>Exit · Esc</button>}
    </div>
  );
}
function Missing({ counting, what }: { counting: boolean; what: string }) {
  return (
    <p role="status">
      {counting
        ? what + " is being counted…"
        : what + " is not in this report. Regenerate it to add this panel."}
    </p>
  );
}
function Results({
  keep,
  w,
  report,
  p,
  self,
  tasks,
  show,
  save,
  section,
  meeting,
  present,
  view,
  look,
  counting,
}: {
  counting: boolean;
  view: ViewId;
  look: (v: ViewId) => void;
  w: Workspace;
  keep: (text: string) => void;
  report: Report;
  p: Profile;
  self: boolean;
  tasks: Record<string, Task>;
  show: Show;
  save: (task: Task) => void;
  meeting: boolean;
  present: (v: boolean) => void;
  section: string;
}) {
  const { scope: s, data } = report,
    o = self ? data.rival : data.ours,
    prior = data.past;
  const [active, pick] = useState(""),
    [skill, skillSet] = useState(""),
    [actor, person] = useState(""),
    [role, agentSet] = useState(""),
    [layer, paint] = useState("Casts"),
    [phase, time] = useState(""),
    [round, choose] = useState(""),
    [filter, restrict] = useState(
      section === "predictability" || self ? "All" : "Priority",
    ),
    [term, search] = useState("");
  const gs = roster(w, p),
    game = gs[0],
    ours = roster(w, o);
  const scout = report.scout?.[self ? "ours" : "rival"],
    subject = game.teams[p.team];
  const draft = (r: Finding): Task => ({
    note: "",
    star: false,
    priority: "2 · Normal",
    review: "To review",
    status: "",
    ...(tasks[r.pattern_id] as Task | undefined),
    finding: { ...r, ...strategy(r, self, o, s) },
    name: w.names[r.player],
  });
  const candidates = filter === "Priority" ? top(p, tasks) : p.findings;
  const found = candidates.filter(
    (f) =>
      (filter === "Reviewed"
        ? !!tasks[f.pattern_id]
        : tasks[f.pattern_id]?.review !== "Dismissed") &&
      (!["attacker", "defender"].includes(filter) || f.side === filter) &&
      (!["Origin", "Sequence", "Timing", "Opening", "Operator"].includes(
        filter,
      ) ||
        f.kind === filter) &&
      [f.title, f.agent, w.names[f.player], f.location]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase()),
  );
  const f = found.find((r) => r.pattern_id === active) || found[0];
  const plan = f && strategy(f, self, o, s);
  const contrast =
    f && o.dna[f.kind === "Operator" ? 5 : f.kind === "Opening" ? 4 : 0];
  const relevant =
    contrast?.total >= 10
      ? "Compare " +
        contrast.name.toLowerCase() +
        " in the other team’s history · " +
        value(contrast) +
        ". " +
        (f.kind === "Operator"
          ? "Rehearse each side of the sightline."
          : f.kind === "Opening"
            ? "Assign the second player to trade."
            : "Keep a second utility option for the re-hit.")
      : "Insufficient comparison evidence for a team-specific adjustment.";
  const task =
    f &&
    (tasks[f.pattern_id] || {
      finding: { ...f, ...plan },
      name: w.names[f.player],
      note: "",
      status: "",
      priority: "2 · Normal",
      review: "To review",
      star: false,
    });
  const selected = new Set(f?.events);
  const points = (
    layer === "Both teams" ? [...p.points, ...o.points] : p.points
  ).filter(
    (e) =>
      (!skill || e.target === skill) &&
      (!actor || e.actor === actor) &&
      (!role || e.agent === role) &&
      (!round || e.rid === round) &&
      (!phase || phase === band(e)) &&
      (layer === "Finding"
        ? selected.has(e.eid)
        : layer === "Operator"
          ? e.weapon === "operator"
          : layer === "Openers"
            ? e.opening
            : e.kind === cast),
  );
  const primary = top(p, tasks);
  const opener = o.dna[4];
  const weakness =
    opener.total >= 10 && opener.hits * 2 < opener.total
      ? "Review first-contact spacing. More opening duels were lost than won."
      : "Review first contacts in context. Repetition alone does not establish a weakness.";
  const dna = (
    <div data-part className="dnaSlot">
      <DNA p={p} o={o} s={s} show={show} self={self} />
    </div>
  );
  const evolution = !self && (
    <div data-part className="evoSlot">
      <Evolution changes={data.changes} w={w} p={p} prior={prior} show={show} />
    </div>
  );
  function inspect(r: Finding) {
    show({
      name: r.title + " · " + value(r),
      ids: r.refs,
      events: r.events,
      detail: r.reason + " · " + interval(r) + " · " + r.location,
    });
  }
  const mapW = {
    ...w,
    team: game.teams[p.team],
    f: initial(p.team),
    games: gs,
    play: (rid: string) =>
      show({
        name: "Recorded round",
        ids: [rid, ...Object.keys(p.rounds).filter((r) => r !== rid)],
      }),
  };
  const card = f && (
    <div className="stack recommendation">
      <div>
        <span className="eyebrow">
          {self ? "Self review" : "Observation"} / {standing(f)}
        </span>
        <h2>
          <Agent name={f.agent} /> {w.names[f.player]} ·{" "}
          <Skill target={f.title} owner={f.agent} /> {title(f.title)}
        </h2>
        <p>
          {agentName(f.agent)} · {f.side} · {f.location || title(s.map)} ·{" "}
          {f.median == null
            ? "freeze end"
            : "median " + f.median.toFixed(1) + " s"}{" "}
          · {f.distinct_games} games / {f.distinct_series} series with support.
        </p>
      </div>
      <div>
        <strong className="blue">{value(f)}</strong> · {f.wins}/{f.hits} rounds
        won with observation
        <br />
        <small>
          {interval(f)} · {indicator(f.coverage, 1)} coverage
        </small>
      </div>
      {f.exceptions && (
        <div className="flex">
          <button
            className="btn"
            disabled={!f.exceptions.length}
            onClick={() =>
              show({
                name: "Exceptions · " + f.title,
                ids: f.exceptions!,
                detail:
                  "Eligible rounds without the recorded pattern. Unlocated candidates excluded.",
              })
            }
          >
            Show exceptions ({f.exceptions.length})
          </button>
          <small>
            {f.total - f.hits - f.exceptions.length} unresolved ·{" "}
            {f.exceptions.filter((id) => p.rounds[id].win).length} wins in
            exceptions
          </small>
        </div>
      )}
      <div className="flex">
        {[f.discovery, f.validation].map((r, i) => (
          <button
            key={i}
            className="btn"
            disabled={!r.total}
            onClick={() =>
              show({
                name: f.title + " · " + value(r),
                ids: r.refs.length ? r.refs : r.eligible,
                events: f.events,
              })
            }
          >
            {i ? "Later" : "Discovery"} ·{" "}
            {r.total ? r.hits + "/" + r.total : "—"}
          </button>
        ))}
      </div>
      <details open={w.analyst}>
        <summary>Why this rank?</summary>
        <p>
          {f.reason}.{" "}
          {f.peer?.rate != null
            ? `More often than ${f.peer.above} of ${f.peer.teams} other teams in the earlier window. Ranked by the gap to their average.`
            : "No comparison with other teams. Ranked by repetition."}{" "}
          Earlier baseline ·{" "}
          {f.baseline == null ? "unavailable" : percent(f.baseline, 1)}. Later
          recurrence · {f.repeats}/{f.validation.series || "—"} series.{" "}
          {f.adjusted != null
            ? "Adjusted p = " + f.adjusted.toPrecision(3)
            : "Too few held-out series to test."}{" "}
          {p.screened} candidates screened. These are exploratory observations.
        </p>
      </details>
      <p>
        <b>Interpretation</b> · {f.interpretation}
      </p>
      <div className="drill">
        <b>{plan.action}</b>
        <p>{plan.drill}</p>
        <p>{relevant}</p>
        {contrast?.total > 0 && (
          <button
            className="link"
            onClick={() =>
              show({
                name: contrast.name,
                ids: contrast.refs.length ? contrast.refs : contrast.eligible,
                detail: contrast.formula,
              })
            }
          >
            Check comparison evidence
          </button>
        )}
      </div>
      <p>
        Alternative · {plan.alternative} Trade-off · {plan.risk} Historical
        outcomes cannot guarantee success.
      </p>
      <div className="flex">
        <button className="primary" onClick={() => inspect(f)}>
          Review evidence <ArrowUpRight size={15} />
        </button>
        <button
          className="btn"
          onClick={() =>
            task.status
              ? w.go("practice-planner")
              : save({ ...task, status: "To review" })
          }
        >
          <ClipboardPlus />
          {task.status ? "View practice" : "Add practice item"}
        </button>
      </div>
      <div className="flex">
        <button
          className="btn"
          aria-pressed={task.star}
          onClick={() => save({ ...task, star: !task.star })}
        >
          {task.star ? "Bookmarked" : "Bookmark finding"}
        </button>
        <select
          aria-label="Review decision"
          value={task.review}
          onChange={(e) => save({ ...task, review: e.target.value })}
        >
          <option>To review</option>
          <option>Intentional</option>
          <option>Dismissed</option>
        </select>
      </div>
      <input
        aria-label="Finding notes"
        value={task.note}
        placeholder="Finding notes · saved locally"
        onChange={(e) => save({ ...task, note: e.target.value })}
      />
    </div>
  );
  return (
    <div className="stack findings">
      {meeting ? (
        <Guide meeting={meeting} present={present} self={self} />
      ) : (
        <Tabs view={view} look={look} self={self} />
      )}
      <View id="plan" view={view} all={meeting}>
        <Signatures
          p={p}
          game={game}
          names={w.names}
          self={self}
          rival={ours[0]?.teams[o.team] ?? "Our team"}
          tasks={tasks}
          show={show}
          dates={span(p)}
          scouted={!!scout || counting}
          detailed={!!w.analyst}
          plan={(r) => strategy(r, self, o, s)}
          openPlanner={() => w.go("practice-planner")}
          practice={(r) => save({ ...draft(r), status: "Planned" })}
          intend={(r) =>
            save({
              ...draft(r),
              review:
                tasks[r.pattern_id]?.review === "Intentional"
                  ? "To review"
                  : "Intentional",
            })
          }
        />
        {!self && (
          <CallSheet
            name={report.name}
            habits={primary}
            tasks={tasks}
            words={(r) => ({
              cue: `${w.names[r.player]}’s ${heading(r)} on ${sides[r.side].toLowerCase()}. ${spot(r)}. ${value(r)}.`,
              action: doubtful(r)
                ? r.alternative
                : strategy(r, self, o, s).action,
              backup: doubtful(r)
                ? strategy(r, self, o, s).action
                : r.alternative,
            })}
            assign={(r, assigned) => save({ ...draft(r), assigned })}
            inspect={inspect}
          />
        )}
        {section === "counter-strategy" && (
          <section className="panel pad stack">
            <h2>Practice options · {title(s.map)}</h2>
            {primary.map((r) => (
              <article key={r.pattern_id} className="drill">
                <b>
                  {w.names[r.player]} · {r.title} · {r.side} · {value(r)}
                </b>
                <p>
                  {r.location} · {r.strength} · {r.interpretation}
                </p>
                <p>
                  {strategy(r, self, o, s).action}{" "}
                  {strategy(r, self, o, s).drill} Alternative · {r.alternative}{" "}
                  Cost · {r.risk}
                </p>
                <button className="link" onClick={() => inspect(r)}>
                  Review evidence
                </button>
              </article>
            ))}
          </section>
        )}
      </View>
      {!self && (
        <View id="check" view={view} all={false}>
          <PastMatches scope={s} team={subject} show={show} />
        </View>
      )}
      <View id="operator" view={view} all={meeting}>
        {scout ? (
          <OperatorSetup data={scout} team={subject} game={game} show={show} />
        ) : (
          <Missing counting={counting} what="Operator setup" />
        )}
        <Personnel p={p} show={show} w={w} />
      </View>
      <View id="rounds" view={view} all={meeting}>
        {scout ? (
          <div className="twins">
            <Situations data={scout} team={subject} game={game} show={show} />
            <Lineups data={scout} team={subject} />
          </div>
        ) : (
          <Missing counting={counting} what="Round situations" />
        )}
      </View>
      <View id="map" view={view} all={meeting}>
        <div className="workbench">
          <div className="stack">
            <section className="panel pitch">
              <div className="flex pad">
                <select
                  aria-label="Map layer"
                  value={layer}
                  onChange={(e) => paint(e.target.value)}
                >
                  {[
                    "Casts",
                    "Finding",
                    "Openers",
                    "Operator",
                    "Both teams",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <select
                  aria-label="Round phase"
                  value={phase}
                  onChange={(e) => time(e.target.value)}
                >
                  <option value="">All phases</option>
                  {["buy", "early", "mid", "late"].map((k) => (
                    <option key={k} value={k}>
                      {title(k)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Map round"
                  value={round}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">All rounds</option>
                  {Object.entries(p.rounds).map(([id, r]) => (
                    <option key={id} value={id}>
                      {r.date} · R{r.n} · {r.side}
                    </option>
                  ))}
                </select>
                <strong className="push">
                  {points.filter((e) => e.x != null).length} located
                </strong>
              </div>
              <details className="pad">
                <summary>Filter observations</summary>
                <div className="flex">
                  <Select
                    name="Map ability"
                    options={options(Object.keys(p.abilities), (n) =>
                      skillName(n),
                    )}
                    empty="All abilities"
                    value={skill}
                    change={skillSet}
                  />
                  <Select
                    name="Map player"
                    options={Object.fromEntries(
                      p.players.map((a) => [a.id, a.name]),
                    )}
                    empty="All players"
                    value={actor}
                    change={person}
                  />
                  <Select
                    name="Map agent"
                    options={options(Object.keys(p.agents), agentName)}
                    empty="All agents"
                    value={role}
                    change={agentSet}
                  />
                </div>
              </details>
              <Board
                detail
                key={game.map + p.team}
                w={mapW}
                game={game}
                points={points}
                lockMap
                heading={title(game.map)}
              />
              <p>
                {!points.length ? "No plotted events for this selection. " : ""}
                Casts · interpolated origins and aim. Kills · recorded actor
                locations. Missing positions omitted. Heat combines
                observations.{" "}
                {layer === "Both teams"
                  ? "Points show subject blue and comparison rose."
                  : ""}
              </p>
            </section>
            <div data-part className="panel pad stack compareSlot">
              <h2>Comparison · same map & side filter</h2>
              <p>
                {ours.length
                  ? ours[0].teams[o.team] +
                    " · " +
                    span(o) +
                    " · " +
                    o.series.length +
                    " series"
                  : "No comparable history."}{" "}
                {ours.length ? weakness : ""}
              </p>
              {o.series.length > 0 && (
                <button
                  className="link"
                  onClick={() =>
                    show({
                      name: "Comparison opening duels",
                      ids: opener.eligible,
                    })
                  }
                >
                  Review comparison openings · {value(opener)}
                </button>
              )}
              {o.findings.slice(0, 2).map((other) => (
                <button
                  key={other.pattern_id}
                  className="row"
                  onClick={() => inspect(other)}
                >
                  {w.names[other.player]} · {other.title}
                  <strong className="push">{value(other)}</strong>
                </button>
              ))}
            </div>
            <section data-part className="panel roundSlot">
              <header>
                <h2>Recommended rounds</h2>
              </header>
              <RoundList
                w={{
                  ...w,
                  play: (id) =>
                    show({
                      name: "Round comparison",
                      ids: [
                        id,
                        ...primary
                          .flatMap((g) => g.refs.slice(0, 2))
                          .filter((i) => i !== id),
                      ],
                    }),
                }}
                refs={uniq(primary.flatMap((a) => a.refs.slice(-2))).slice(
                  0,
                  6,
                )}
              />
            </section>
          </div>
          <section data-part className="panel queue">
            <header>
              <h2>{self ? "Self-scouting queue" : "Review priorities"}</h2>
              <strong className="push">{found.length}</strong>
            </header>
            <div className="flex pad">
              <select
                aria-label="Pattern category"
                value={filter}
                onChange={(e) => {
                  restrict(e.target.value);
                  paint("Casts");
                }}
              >
                {[
                  "Priority",
                  "All",
                  "defender",
                  "attacker",
                  "Origin",
                  "Timing",
                  "Sequence",
                  "Opening",
                  "Operator",
                  "Reviewed",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <input
                placeholder="Ability, player or site"
                aria-label="Search findings"
                value={term}
                onChange={(e) => {
                  search(e.target.value);
                  if (filter === "Priority") restrict("All");
                }}
              />
            </div>
            <div className="scroll">
              {found.map((r, i) => (
                <button
                  className="row tendency"
                  key={r.pattern_id}
                  aria-pressed={r === f}
                  onClick={() => {
                    skillSet("");
                    person("");
                    agentSet("");
                    pick(r.pattern_id);
                    paint(r.events.length ? "Finding" : "Operator");
                    choose("");
                    time("");
                  }}
                >
                  <small>{String(i + 1).padStart(2, "0")}</small>
                  <span>
                    <b>{title(r.title)}</b>
                    <small>
                      {w.names[r.player]} · {r.side} · {standing(r)}
                    </small>
                  </span>
                  <strong className="push">
                    {r.hits}/{r.total}
                  </strong>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
            {card || (
              <Empty>No matching findings. Try All or widen the filters.</Empty>
            )}
          </section>
        </div>
        {f && plan && !self && !meeting && (
          <details className="panel pad">
            <summary>Counter rehearsal · {agentName(f.agent)}</summary>
            <p>
              Observed · {f.title} · {value(f)} on {f.side} · {f.strength}
            </p>
            <p>
              Our opening wins · {value(o.dna[4])}.{" "}
              {s.side
                ? "Select both sides before comparing responses."
                : o.dna[4].total < 10
                  ? "Limited evidence. Confirm role assignments in practice."
                  : o.dna[4].hits * 2 < o.dna[4].total
                    ? "Rehearse a supported first contact before contesting space."
                    : "Rehearse both a guarded opening and a faster alternative."}
            </p>
            <p>
              Hypothesis · {plan.action} Risk · {plan.risk} Alternative ·{" "}
              {plan.alternative}
            </p>
            <button className="link" onClick={() => inspect(f)}>
              Review cue
            </button>{" "}
            <button
              className="link"
              disabled={!o.dna[4].total}
              onClick={() =>
                show({ name: "Our opening duels", ids: o.dna[4].eligible })
              }
            >
              Our evidence
            </button>
          </details>
        )}
      </View>
      <View id="profile" view={view} all={meeting}>
        {section === "evolution" && evolution}
        {dna}
        {section !== "evolution" && evolution}
        {!self && !!data.vulnerabilities?.length && (
          <details className="panel pad">
            <summary>
              Vulnerability review · {data.vulnerabilities.length} leads
            </summary>
            <p>
              Compare opening and round wins with earlier series. A drop of 5
              percentage points needs at least 30 observations and three series
              per window. Opponent mix and patches may explain a shift.
            </p>
            {data.vulnerabilities.map((v) => {
              const m = p.dna[v.index],
                b = prior.dna[v.index];
              return (
                <article className="stack" key={v.index}>
                  <h3>
                    {m.name} · −{(100 * v.drop).toFixed(1)} pp
                  </h3>
                  <p>
                    {v.confirmed
                      ? "Review shift after series test"
                      : "Exploratory only"}{" "}
                    · {value(b)} → {value(m)} · {interval(m)} · {m.formula}
                  </p>
                  <p>
                    {v.index === 4
                      ? "Test paired pressure at first contact. Keep a retreat route against a counter-flash."
                      : "Check lost rounds for repeated decisions before changing the plan. Economy differences can distort this signal."}
                  </p>
                  <div className="flex">
                    <button
                      className="btn"
                      onClick={() =>
                        show({ name: m.name + " · recent misses", ids: v.refs })
                      }
                    >
                      Inspect losses
                    </button>
                    <button
                      className="link"
                      onClick={() =>
                        show({
                          name: m.name + " · earlier sample",
                          ids: b.eligible,
                        })
                      }
                    >
                      Earlier rounds
                    </button>
                  </div>
                </article>
              );
            })}
          </details>
        )}
        {!self && <Forecast scope={s} />}
      </View>
      {!meeting && (
        <View id="ask" view={view} all={false}>
          <Analyst
            key={report.id}
            scope={s}
            open={(panel) =>
              look(panel === "operator-setup" ? "operator" : "rounds")
            }
            {...{ self, keep, show }}
          />
        </View>
      )}

      <p className="method">
        {data.version} · {s.recent ? "Last " + s.recent : "All"} eligible series
        per team · 5 m radius · minimum {s.minimum} eligible rounds and 3
        discovery hits. Up to 80 patterns per team. Series resampling is
        descriptive. Positions do not identify landings. Confirm on VOD.
        Evidence missing from GRID cannot be counted.
      </p>
    </div>
  );
}

type Score = {
  n: number;
  brier: number;
  ece: number;
  logloss: number;
  accuracy: number;
};
type Trial = {
  n: number;
  accuracy: number | null;
  last_series: number | null;
  model: Score;
  reference: Score;
};
type Model = {
  operator?: {
    status: string;
    enabled: boolean;
    validation?: Trial;
    test?: Trial;
  };
  status: string;
  first: string;
  start: string;
  hold: string;
  last: string;
  fingerprint: string;
  maps: Record<
    string,
    {
      target: string;
      test: Score[];
      validation: Score[];
      enabled: boolean;
      teams: Record<
        string,
        {
          hits: number;
          total: number;
          games: string[];
          probability: number | null;
        }
      >;
    }
  >;
};
function Forecast({ scope }: { scope?: Scope }) {
  const { data, error } = useData<Model>("/data/forecast");
  const selected = scope && data?.maps[scope.map],
    record = scope && selected?.teams[scope.opponent];
  const unrestricted =
    scope &&
    !scope.until &&
    !scope.since &&
    !scope.tournament &&
    !scope.player &&
    !scope.agent &&
    !scope.patch &&
    !scope.side;
  return (
    <details className="panel pad">
      <summary>
        {scope ? "Opponent forecast" : "Model validation"} ·{" "}
        {data?.status || (error ? "Unavailable" : "Checking")}
      </summary>
      {data?.first && (
        <>
          <p>
            Pre-series agent pick · entire archive {data.first} – {data.last}.
            Independent of the recent preparation window. Validation from{" "}
            {data.start}, final test from {data.hold}. Historical simulation
            only.
          </p>
          {scope &&
            (!record || !selected || !unrestricted ? (
              <p>No estimate for this filter combination.</p>
            ) : (
              <>
                <h3>
                  {selected.target} · {record.hits}/{record.total} team games on{" "}
                  {title(scope.map)}
                </h3>
                {record.probability == null ? (
                  <p>
                    Historical frequency only. Evidence or validation below
                    threshold.
                  </p>
                ) : (
                  <>
                    <label>
                      Next comparable team game ·{" "}
                      {(record.probability * 100).toFixed(1)}%{" "}
                      <progress value={record.probability} max={1} />
                    </label>
                    <p>
                      Estimate blends prior team picks with four games of
                      map-wide history. Rosters and patches can change.
                    </p>
                  </>
                )}
                <details>
                  <summary>Historical game references</summary>
                  <p style={{ overflowWrap: "anywhere" }}>
                    {record.games.join(" · ")}
                  </p>
                </details>
              </>
            ))}
          <p>
            Lower Brier, log loss and calibration error are better. The
            candidate must beat both baselines on both losses with calibration
            error ≤ 0.10 across at least 50 eligible team games and 20 series
            per window.
          </p>
          {Object.entries(data.maps)
            .filter(([m]) => !scope || m === scope.map)
            .map(([m, row]) => (
              <details key={m}>
                <summary>
                  {title(m)} · {row.target} ·{" "}
                  {row.enabled ? "Passed checks" : "Withheld"}
                </summary>
                {[row.validation, row.test].map((scores, j) => (
                  <div key={j}>
                    <b>{j ? "Final test" : "Validation"}</b>
                    {scores.map((v, i) => (
                      <p key={i}>
                        {
                          [
                            "Map baseline",
                            "Team baseline",
                            "Smoothed candidate",
                          ][i]
                        }{" "}
                        ·{" "}
                        {v.n
                          ? v.n +
                            " team games · Brier " +
                            v.brier.toFixed(3) +
                            " · log loss " +
                            v.logloss.toFixed(3) +
                            " · calibration " +
                            v.ece.toFixed(3) +
                            " · accuracy " +
                            (100 * v.accuracy).toFixed(1) +
                            "%"
                          : "No eligible sample"}
                      </p>
                    ))}
                  </div>
                ))}
              </details>
            ))}
          {data.operator?.test && data.operator.validation && (
            <details>
              <summary>
                Operator holder next series ·{" "}
                {data.operator.enabled ? "Passed checks" : "Withheld"}
              </summary>
              <p>
                Will the player who led Operator rounds over the last five
                series lead again? Series with fewer than three Operator rounds
                are left out. Counted history is shown in Operator setup. No
                probability is shown unless both windows pass.
              </p>
              {[data.operator.validation, data.operator.test].map((t, i) => (
                <p key={i}>
                  <b>{i ? "Final test" : "Validation"}</b> · {t.n} team series ·
                  five-series leader right {percent(t.accuracy ?? 0, 1)} ·
                  last-series leader right {percent(t.last_series ?? 0, 1)} ·
                  calibration error {t.model.ece?.toFixed(3) ?? "—"}
                </p>
              ))}
            </details>
          )}
          <small>pick-1 · {data.fingerprint.slice(0, 12)}</small>
        </>
      )}
      {error && <p>Forecast unavailable. Historical reports still work.</p>}
    </details>
  );
}
