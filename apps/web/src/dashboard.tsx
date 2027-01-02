import { Combinations } from "./tactical";
import { Skill, Compositions } from "./agent-ui";
import { skillName, options, agentName } from "./agents";
import { History, Recent } from "./history";
import { useId, useState } from "react";
import {
  Map as MapIcon,
  ChevronRight,
  ArrowUpRight,
  ArrowRight,
  Trophy,
  Crosshair,
  ScanLine,
  Sparkles,
  MoveUpRight,
  MoveDownRight,
} from "lucide-react";
import { Board } from "./board";
import {
  Workspace,
  metricSeries,
  color,
  title,
  percent,
  opponent,
  cast,
  distinct,
} from "./lib";
import { Summary, Select, Thumb, Empty, Agent } from "./shared";

function Spark({ line, stroke }: { line: number[]; stroke: string }) {
  const id = useId();
  if (line.length < 2) return null;
  const min = Math.min(...line),
    span = Math.max(0.02, Math.max(...line) - min);
  const path = line
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (2 + (124 * i) / (line.length - 1)) +
        "," +
        (37 - (32 * (v - min)) / span),
    )
    .join(" ");
  return (
    <svg
      role="img"
      aria-label="Rolling five-map trend"
      viewBox="0 0 128 48"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop offset="0" stopColor={stroke} stopOpacity=".32" />
          <stop offset="1" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + "L126 48 H2Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth="1.9"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function Metrics({ w }: { w: Workspace }) {
  return (
    <div className="cards">
      {w.a.metrics.slice(0, 4).map((m, i) => {
        const Icon = [MapIcon, Trophy, Crosshair, ScanLine][i],
          line = metricSeries(w.a, i);
        const change =
          line.length >= 10 && line.at(-1) != null && line.at(-6) != null
            ? (line.at(-1)! - line.at(-6)!) * 100
            : null;
        return (
          <button
            key={m.label}
            className="stat panel"
            title={
              m.definition +
              ". Trend compares the last five maps with the previous five (percentage points)."
            }
            onClick={() => w.evidence(m.definition, m.refs)}
          >
            <span>
              <Icon size={17} color={color(i)} />
              {m.label}
            </span>
            <strong>{percent(m.hits, m.total)}</strong>
            <Spark line={line.filter((v) => v !== null)} stroke={color(i)} />
            <small>
              {change !== null && (
                <em
                  className={
                    i === 3 ? "neutral" : change >= 0 ? "positive" : "negative"
                  }
                >
                  {change >= 0 ? (
                    <MoveUpRight size={12} />
                  ) : (
                    <MoveDownRight size={12} />
                  )}
                  {Math.abs(change).toFixed(1)} pp
                </em>
              )}
              {m.hits} / {m.total}
            </small>
          </button>
        );
      })}
    </div>
  );
}
export function mapData(w: Pick<Workspace, "games" | "f">) {
  const data = distinct(w.games.map((g) => g.map)).map((name) => {
    const gs = w.games.filter((g) => g.map === name),
      wins = gs.filter((g) => g.winner === w.f.team).length;
    return { name, n: gs.length, wins };
  });
  return data.sort((a, b) => b.n - a.n);
}
export function Maps({ w }: { w: Workspace }) {
  const [all, set] = useState(false),
    data = mapData(w);
  return (
    <section className="panel mapstats">
      <header>
        <h2>Map performance</h2>
        <span className="push muted">Win rate</span>
      </header>
      <div className="maps">
        {data.slice(0, all ? undefined : 5).map(({ name, n, wins }) => (
          <button
            key={name}
            onClick={() => w.update({ map: name })}
            className="maprow"
            title={"Filter to " + title(name)}
          >
            <Thumb name={name} />
            <div>
              <div className="flex">
                <b>{title(name)}</b>
                <small>
                  {wins}W – {n - wins}L
                </small>
              </div>
              <div className="bar">
                <i style={{ width: (100 * wins) / n + "%" }} />
              </div>
            </div>
            <strong>{Math.round((100 * wins) / n)}%</strong>
          </button>
        ))}
      </div>
      {data.length > 5 ? (
        <button className="foot" onClick={() => set(!all)}>
          {all ? "Show fewer maps" : "View all " + data.length + " maps"}
          <ArrowRight size={15} />
        </button>
      ) : (
        <button className="foot" onClick={() => w.go("scouting")}>
          Open scouting <ArrowRight size={15} />
        </button>
      )}
    </section>
  );
}
export function Matches({ w }: { w: Workspace }) {
  const [all, set] = useState(false);
  return (
    <section className="panel">
      <header>
        <h2>Recent maps</h2>
        {w.games.length > 5 && (
          <button className="push link" onClick={() => set(!all)}>
            {all ? "Collapse" : "View all"}
            <ArrowUpRight size={15} />
          </button>
        )}
      </header>
      <div className="scroll">
        {w.games.slice(0, all ? undefined : 5).map((g) => {
          const opp = opponent(g, w.f.team),
            win = g.winner === w.f.team;
          return (
            <button
              className="row"
              key={g.gid}
              onClick={() =>
                w.play(w.a.rounds.find((r) => r.gid === g.gid)!.rid)
              }
            >
              <span className={"tag " + (win ? "positive" : "negative")}>
                {win ? "W" : "L"}
              </span>
              <b className="opp">vs {g.teams[opp]}</b>
              <strong>
                {g.scores[w.f.team]} : {g.scores[opp]}
              </strong>
              <span>{title(g.map)}</span>
              <small className="push">{g.date}</small>
              <ChevronRight size={15} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
export function Insights({ w, limit = 4 }: { w: Workspace; limit?: number }) {
  const list = w.a.patterns.slice(0, limit);
  return (
    <section className="panel insights">
      <header>
        <Sparkles size={17} className="blue" />
        <h2>
          {limit === 3
            ? "Things to review"
            : limit === 4
              ? "Scouting insights"
              : "Repeated tendencies"}
        </h2>
        {limit === 4 && (
          <button className="push link" onClick={() => w.go("patterns")}>
            Explore <ArrowUpRight size={15} />
          </button>
        )}
      </header>
      {!list.length && (
        <Empty>No pattern observed in three distinct rounds.</Empty>
      )}
      {list.map((p, i) => (
        <button
          className="insight"
          key={i}
          onClick={() => w.evidence(p.label, p.refs)}
        >
          <div className="flex">
            <b>{p.label}</b>
            <strong className="blue push">
              {p.hits}/{p.total}
            </strong>
          </div>
          <small>
            {p.games} maps · {p.series} series ·{" "}
            {p.total < 10 ? "Small sample" : "Eligible rounds"}{" "}
            <ChevronRight size={13} />
          </small>
          {limit > 4 && (
            <p>
              {p.later} {p.advice}
            </p>
          )}
        </button>
      ))}
    </section>
  );
}
export function Bars({
  counts,
  unit = "",
}: {
  counts: Record<string, number>;
  unit?: string;
}) {
  const max = Math.max(...Object.values(counts), 1);
  return Object.keys(counts).length ? (
    <div className="bars">
      {Object.entries(counts).map(([label, n], i) => (
        <div key={label}>
          <span>
            <Skill target={label} />{" "}
            {skillName(label) === label ? title(label) : skillName(label)}
          </span>
          <div className="bar">
            <i style={{ width: (100 * n) / max + "%", background: color(i) }} />
          </div>
          <strong>
            {n}
            {unit}
          </strong>
        </div>
      ))}
    </div>
  ) : (
    <Empty>No observations.</Empty>
  );
}
export function Roster({ w }: { w: Workspace }) {
  const players = distinct(
    w.games.flatMap((g) =>
      g.roster.filter((p) => p.team === w.f.team).map((p) => p.pid),
    ),
  );
  return (
    <section className="panel">
      <header>
        <h2>Players & agents</h2>
      </header>
      {players.map((id) => {
        const agents = w.games.flatMap((g) =>
          g.roster
            .filter((p) => p.pid === id && p.team === w.f.team)
            .map((p) => p.agent),
        );
        return (
          <button
            key={id}
            className="row"
            onClick={() => w.update({ player: id })}
          >
            <b>{w.names[id]}</b>
            <span className="push">{agents.length} maps</span>
            {distinct(agents).map((a) => (
              <span
                key={a}
                title={
                  agentName(a) +
                  " · " +
                  agents.filter((n) => n === a).length +
                  "/" +
                  agents.length +
                  " maps"
                }
              >
                <Agent name={a} />
              </span>
            ))}
            <ChevronRight size={14} />
          </button>
        );
      })}
    </section>
  );
}
export function Overview({ w }: { w: Workspace }) {
  const game = w.games.find((g) => g.map === w.map)!,
    mapIds = new Set(w.games.filter((g) => g.map === w.map).map((g) => g.gid)),
    points = w.a.points.filter(
      (p) => p.kind === cast && mapIds.has(p.rid.split(".")[0]),
    );
  return (
    <>
      <Metrics w={w} />
      <History w={w} />
      <Compositions w={w} />
      <div className="grid">
        <Insights w={w} limit={3} />
        <Recent w={w} />
      </div>
      <div className="grid">
        <section className="panel boardcard">
          <Board
            key={w.map}
            w={w}
            game={game}
            points={points}
            heading="Utility heatmap"
          />
          <div className="foot">
            <span>Interpolated cast origins</span>
            <button className="link push" onClick={() => w.go("utility")}>
              Utility analysis <ArrowRight size={15} />
            </button>
          </div>
        </section>
        <Maps w={w} />
      </div>
      <div className="grid">
        <Matches w={w} />
        <Roster w={w} />
      </div>
      <div className="grid">
        <section className="panel">
          <header>
            <h2>Side performance</h2>
          </header>
          {[...w.a.metrics.slice(4, 7), w.a.metrics[9]].map((m) => (
            <Summary key={m.label} w={w} m={m} />
          ))}
        </section>
        <section className="panel">
          <header>
            <h2>Ability timing</h2>
          </header>
          <Bars counts={w.a.timings} />
        </section>
      </div>
    </>
  );
}
export function abilityOptions(a: string[]) {
  const first = [
    "trapwire",
    "alarmbot",
    "turret",
    "shear",
    "trademark",
    "recon-bolt",
    "dark-cover",
  ];
  return [
    ...first.filter((s) => a.includes(s)),
    ...a.filter((s) => !first.includes(s)),
  ];
}
export function Utility({
  w,
  tactical = false,
}: {
  w: Workspace;
  tactical?: boolean;
}) {
  const [round, set] = useState("");
  const { a, f } = w,
    g = w.games.find((g) => g.map === w.map)!,
    gids = new Set(w.games.filter((g) => g.map === w.map).map((g) => g.gid));
  const rs = a.rounds.filter((r) => gids.has(r.gid)),
    points = a.points.filter(
      (p) =>
        p.kind === cast &&
        gids.has(p.rid.split(".")[0]) &&
        (!round || round === p.rid),
    );
  const count = points.filter((p) => p.x !== null).length;
  const counts: Record<string, number> = {};
  for (const p of points) counts[p.target] = (counts[p.target] || 0) + 1;
  return (
    <>
      <div className="flex filters">
        <Select
          name="Ability"
          empty="All abilities"
          value={f.ability}
          options={options(abilityOptions(a.abilities), (v) => skillName(v))}
          change={(v) => w.update({ ability: v || null })}
        />
        <Select
          name="Round"
          value={round}
          empty="All rounds"
          options={Object.fromEntries(
            rs.map((r) => [
              r.rid,
              w.games.find((g) => g.gid === r.gid)?.date + " · R" + r.n,
            ]),
          )}
          change={set}
        />
        <Select
          name="Radius"
          options={{
            200: "2 m radius",
            400: "4 m radius",
            600: "6 m radius",
            800: "8 m radius",
          }}
          value={f.radius}
          change={(v) => w.update({ radius: +v })}
        />
        <span>
          {count} of {points.length} casts mapped · origins only
        </span>
      </div>
      {!round && !tactical && <Combinations w={w} key={w.map} />}
      <div className={tactical ? "stack" : "grid"}>
        <Board
          key={w.map}
          w={w}
          game={g}
          points={points}
          heading="Utility heatmap"
          detail
        />
        <section className="panel">
          <header>
            <h2>Round evidence</h2>
            <small className="push">{points.length} casts</small>
          </header>
          <div className="scroll tallList">
            {points
              .slice()
              .reverse()
              .slice(0, 100)
              .map((p) => (
                <button
                  key={p.eid}
                  className="row"
                  onClick={() => w.play(p.rid)}
                >
                  <Agent name={gAgent(w, p.actor, p.rid)} />
                  <div>
                    <b>
                      <Skill
                        target={p.target}
                        owner={gAgent(w, p.actor, p.rid)}
                      />{" "}
                      {skillName(p.target, gAgent(w, p.actor, p.rid))}
                    </b>
                    <small>
                      {w.names[p.actor]} ·{" "}
                      {p.quality === "ok" ? "Mapped" : p.quality}
                    </small>
                  </div>
                  <small className="push">
                    R{p.rid.split(".")[1]} · {p.sec.toFixed(1)}s
                  </small>
                  <ChevronRight size={14} />
                </button>
              ))}
            {!points.length && <Empty>No matching casts.</Empty>}
            {points.length > 100 && (
              <button
                className="foot"
                onClick={() =>
                  w.evidence(
                    "All cast rounds",
                    distinct(points.map((p) => p.rid)),
                  )
                }
              >
                Show all supporting rounds
              </button>
            )}
          </div>
        </section>
      </div>
      <div className="grid">
        <section className="panel">
          <header>
            <h2>Ability usage · {title(w.map)}</h2>
          </header>
          <Bars
            counts={Object.fromEntries(
              Object.entries(counts)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 12),
            )}
          />
        </section>
        <section className="panel">
          <header>
            <h2>Cast timing · selection</h2>
          </header>
          <Bars counts={a.timings} />
          <Summary w={w} m={a.metrics[6]} />
          <p>
            Buy phase precedes freeze end. Early covers 0–20s, mid covers 20–60s
            and late starts at 60s. Aim arrows indicate view direction only.
          </p>
        </section>
      </div>
      <Insights
        w={{
          ...w,
          a: {
            ...a,
            patterns: a.patterns.filter(
              (p) =>
                p.label.startsWith(title(w.map)) &&
                (p.x !== null || p.label.includes("First ")),
            ),
          },
        }}
        limit={8}
      />
    </>
  );
}
function gAgent(w: Workspace, pid: string, id: string) {
  return (
    w.games
      .find((g) => g.gid === id.split(".")[0])
      ?.roster.find((p) => p.pid === pid)?.agent || "Unknown"
  );
}
