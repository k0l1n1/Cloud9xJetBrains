import { WeaponReview, bands, killBand } from "./tactical";
import { Agent } from "./agent-ui";
import { useState } from "react";
import {
  Workspace,
  Filter,
  query,
  useData,
  S,
  cast,
  kill,
  title,
  distinct,
  opponent,
} from "./lib";
import { Board } from "./board";
import { Summary, Select, Empty } from "./shared";
import { Bars, Insights } from "./dashboard";

export function Weapons({ w }: { w: Workspace }) {
  const { f, a } = w,
    g = w.games.find((g) => g.map === w.map)!,
    label = title(f.weapon);
  const onMap = new Set(
    w.games.filter((x) => x.map === w.map).map((x) => x.gid),
  );
  const users = distinct(a.rounds.flatMap((r) => r.owners || []))
    .map((id) => ({
      id,
      rounds: a.rounds.filter((r) => r.owners?.includes(id)),
    }))
    .sort((a, b) => b.rounds.length - a.rounds.length);
  const [band, set] = useState(""),
    [side, choose] = useState("");
  const scoped = new Set(
    a.rounds
      .filter((r) => onMap.has(r.gid) && (!side || r.side === side))
      .map((r) => r.rid),
  );
  const events = a.points.filter(
    (p) =>
      p.kind === kill &&
      scoped.has(p.rid) &&
      (!band || killBand(p.sec) === band),
  );
  const allWindows = a.windows ?? [];
  const time = bands.filter(
    (b) => b !== "buy" || allWindows.some((v) => v.band === "buy"),
  );
  const totalKills = allWindows.reduce((n, v) => n + v.kills, 0);
  return (
    <>
      <div className="flex filters">
        <Select
          name="Weapon"
          options={["operator", "odin"]}
          value={f.weapon}
          change={(v) => w.update({ weapon: v as Filter["weapon"] })}
        />
        <span>
          Freeze-end inventory · Purchases, active hand and transfers
          unavailable
        </span>
      </div>
      <WeaponReview {...{ w, band, set, side, choose }} />
      {a.clipped && (
        <p>
          Map points are sampled by the event limit. Profile counts include all
          matching events.
        </p>
      )}
      <div className="grid">
        <Board
          w={w}
          key={w.map}
          points={events}
          game={g}
          heading={[label + " kills", side, band].filter(Boolean).join(" · ")}
          detail
        />
        <div className="stack">
          <section className="panel">
            <header>
              <h2>Round outcomes</h2>
            </header>
            {[3, 7, 8].map((i) => (
              <Summary key={i} m={a.metrics[i]} w={w} />
            ))}
            <p>
              Possession and wins are associated. These figures cannot establish
              cause.
            </p>
          </section>
          <section className="panel">
            <header>
              <h2>Holders · rounds</h2>
            </header>
            {users.map(({ id, rounds }) => (
              <button
                key={id}
                className="row"
                onClick={() =>
                  w.evidence(
                    w.names[id] + " · " + label,
                    rounds.map((r) => r.rid),
                  )
                }
              >
                {distinct(
                  w.games
                    .filter((g) => rounds.some((r) => r.gid === g.gid))
                    .flatMap((g) =>
                      g.roster
                        .filter((p) => p.pid === id && p.team === f.team)
                        .map((p) => p.agent),
                    ),
                ).map((n) => (
                  <Agent key={n} name={n} />
                ))}
                <b>{w.names[id]}</b>
                <span className="push">
                  {rounds.filter((r) => r.side === "attacker").length} ATK ·{" "}
                  {rounds.filter((r) => r.side === "defender").length} DEF
                </span>
                <strong>{rounds.length}</strong>
              </button>
            ))}
            {!users.length && <Empty>No confirmed holders.</Empty>}
          </section>
        </div>
      </div>
      <section className="panel">
        <header>
          <h2>Possession timeline · {title(g.map)}</h2>
          <small className="push">Highlighted rounds indicate possession</small>
        </header>
        {w.games
          .filter((m) => m.map === w.map)
          .map((m) => (
            <div className="row timeline" key={m.gid}>
              <b>
                {m.date} · {m.teams[opponent(m, f.team)]}
              </b>
              <div className="flex">
                {a.rounds
                  .filter((r) => r.gid === m.gid)
                  .map((r) => (
                    <button
                      className={r.owners?.length ? "held" : ""}
                      key={r.rid}
                      title={
                        r.side +
                        " · " +
                        (r.owners?.map((id) => w.names[id]).join(", ") ||
                          "No confirmed holder") +
                        " · Loadout " +
                        (r.economy ?? "unknown")
                      }
                      onClick={() => w.play(r.rid)}
                    >
                      {r.owners === null ? "?" : r.n}
                    </button>
                  ))}
              </div>
            </div>
          ))}
      </section>
      <div className="grid">
        <section className="panel">
          <header>
            <h2>Openings & possession</h2>
          </header>
          {a.weapon_metrics.slice(0, 5).map((m) => (
            <Summary key={m.label} w={w} m={m} />
          ))}
          <p>
            Consecutive snapshots can include a replacement purchase. They
            cannot establish a save.
          </p>
        </section>
        <section className="panel">
          <header>
            <h2>Possession by loadout value</h2>
          </header>
          {a.weapon_metrics.slice(5).map((m) => (
            <Summary key={m.label} w={w} m={m} />
          ))}
          <p>
            Split at the median total loadout value of the selection at freeze
            end. The weapon itself contributes to this value.
          </p>
        </section>
      </div>
      <div className="grid">
        <section className="panel">
          <header>
            <h2>Weapon kills · all weapons</h2>
          </header>
          <Bars
            counts={Object.fromEntries(Object.entries(a.weapons).slice(0, 10))}
          />
        </section>
        <section className="panel">
          <header>
            <h2>{label} kill timing</h2>
          </header>
          <Bars
            counts={Object.fromEntries(
              time.map((t) => [
                t,
                allWindows
                  .filter((v) => v.band === t)
                  .reduce((n, v) => n + v.kills, 0),
              ]),
            )}
          />
          <button
            className="foot"
            onClick={() =>
              w.evidence(
                label + " kill rounds",
                distinct(allWindows.flatMap((v) => v.refs)),
              )
            }
          >
            Review {totalKills} kills
          </button>
        </section>
      </div>
    </>
  );
}
export function Patterns({ w, self }: { w: Workspace; self: boolean }) {
  const [filter, set] = useState("all");
  const items = w.a.patterns.filter(
    (p) =>
      filter === "all" ||
      (filter === "area" ? p.x !== null : p.label.includes(filter)),
  );
  const latest = w.games.find((g) => g.gid === w.a.rounds.at(-1)!.gid)!.sid;
  const timelines = [
    w.a.rounds.filter((r) =>
      w.games.some((g) => g.gid === r.gid && g.sid === latest),
    ),
    w.a.rounds.filter((r) =>
      w.games.some((g) => g.gid === r.gid && g.sid !== latest),
    ),
  ];
  return (
    <>
      <div className="flex">
        <Select
          name="Tendency"
          value={filter}
          options={{
            all: "All tendencies",
            area: "Spatial clusters",
            First: "Early combinations",
            Opener: "Opening duels",
            Held: "Weapon habits",
          }}
          change={set}
        />
        <span>
          Ranked by Wilson lower bound · at least three distinct rounds
        </span>
      </div>
      <div className="grid">
        <Insights w={{ ...w, a: { ...w.a, patterns: items } }} limit={60} />
        <div className="stack">
          <section className="panel">
            <header>
              <h2>{self ? "Practice priorities" : "Preparation priorities"}</h2>
            </header>
            <p>{items[0]?.label || "No repeated sequence found."}</p>
            {items.length > 0 && (
              <p>
                {self
                  ? "Review the repeated setup with your team. Rehearse a second timing and compare the VOD before switching."
                  : items[0].advice}
              </p>
            )}
          </section>
          <section className="panel">
            <header>
              <h2>Utility over time</h2>
            </header>
            {timelines.map((rs, i) => (
              <button
                className="row"
                key={i}
                onClick={() =>
                  w.evidence(
                    "Utility over time",
                    rs.map((r) => r.rid),
                  )
                }
              >
                <b>{i ? "Earlier series" : "Latest series"}</b>
                <span>{rs.length} rounds</span>
                <strong className="push">
                  {rs.length
                    ? (rs.reduce((s, r) => s + r.casts, 0) / rs.length).toFixed(
                        2,
                      )
                    : "—"}{" "}
                  / rd
                </strong>
              </button>
            ))}
            <p>Map, opponent and lineup changes can affect casts per round.</p>
          </section>
        </div>
      </div>
    </>
  );
}
export function Compare({ w }: { w: Workspace }) {
  const [mode, set] = useState<
    "team" | "player" | "side" | "tournament" | "map" | "period"
  >("team");
  const players = Object.fromEntries(
    w.games.flatMap((g) =>
      g.roster.filter((p) => p.team === w.f.team).map((p) => [p.pid, p.name]),
    ),
  );
  const opts: Record<string, string> =
    mode === "team"
      ? Object.fromEntries(w.c.games.flatMap((g) => Object.entries(g.teams)))
      : mode === "player"
        ? players
        : mode === "side"
          ? { attacker: "Attack", defender: "Defense" }
          : mode === "period"
            ? {}
            : Object.fromEntries(
                distinct(
                  w.c.games
                    .filter((g) => w.f.team in g.teams)
                    .map((g) => g[mode]),
                ).map((x) => [x, title(x)]),
              );
  const [left, L] = useState(""),
    [right, R] = useState("");
  const first = left || (mode === "team" ? w.f.team : Object.keys(opts)[0]),
    second = right || Object.keys(opts).find((i) => i !== first);
  const [cut, split] = useState(w.games[Math.floor(w.games.length / 2)].date);
  function compare(id: string | undefined, isSecond: boolean): Filter {
    const f = { ...w.f };
    if (mode === "team") {
      f.opponent = null;
      f.player = null;
    }
    if (mode === "player") {
      f.agent = null;
      f.player = null;
    }
    if (mode === "period") {
      if (isSecond) {
        const next = new Date(cut);
        next.setUTCDate(next.getUTCDate() + 1);
        f.since = next.toISOString().slice(0, 10);
      } else f.until = cut;
    } else Object.assign(f, { [mode]: id });
    return f;
  }
  const fa = compare(first, false),
    fb = compare(second, true);
  const valid = (f: Filter) => !f.since || !f.until || f.since <= f.until;
  const one = useData<S["Analysis"]>(valid(fa) ? query(fa) : ""),
    two = useData<S["Analysis"]>(valid(fb) ? query(fb) : "");
  const ids = distinct(one.data?.rounds.map((r) => r.gid) || []),
    other = new Set(two.data?.rounds.map((r) => r.gid));
  const common = w.c.games.find(
    (g) =>
      ids.includes(g.gid) &&
      w.c.games.some((h) => other.has(h.gid) && h.map === g.map),
  )?.map;
  return (
    <>
      <div className="flex filters">
        <Select
          name="Compare by"
          value={mode}
          options={["team", "player", "side", "map", "tournament", "period"]}
          change={(v) => {
            set(v as typeof mode);
            L("");
            R("");
          }}
        />
        {mode !== "period" ? (
          <>
            <Select
              name="First selection"
              options={opts}
              value={first}
              change={L}
            />
            <span>vs</span>
            <Select
              name="Second selection"
              options={opts}
              value={second}
              change={R}
            />
          </>
        ) : (
          <label>
            Split after{" "}
            <input
              min={w.f.since || undefined}
              max={w.f.until || undefined}
              type="date"
              value={cut}
              onChange={(e) => {
                if (e.target.value) split(e.target.value);
              }}
            />
          </label>
        )}
      </div>
      <div className="grid equal">
        {[one, two].map(({ data, error }, i) => {
          const f = i ? fb : fa,
            gs = w.c.games.filter((g) =>
              data?.rounds.some((r) => r.gid === g.gid),
            ),
            map = gs.find((g) => g.map === common) || gs[0];
          if (mode !== "period" && (!second || first === second))
            return <Empty key={i}>Select two distinct values.</Empty>;
          if (!valid(f))
            return <Empty key={i}>No matching dates in this period.</Empty>;
          if (!data || !map)
            return (
              <Empty key={i}>
                {error || (!data ? "Computing…" : "No matching rounds.")}
              </Empty>
            );
          const pm = {
            ...w,
            games: gs,
            a: data,
            f,
            map: map.map,
            play: (id: string) => w.play(id, f),
          };
          return (
            <div className="stack" key={i}>
              <section className="panel">
                <header>
                  <h2>
                    {mode === "period"
                      ? (i ? "After" : "Through") + " " + cut
                      : opts[(i ? second : first)!]}
                  </h2>
                  <small className="push">{data.rounds.length} rounds</small>
                </header>
                {data.metrics.slice(0, 7).map((m) => (
                  <Summary key={m.label} m={m} w={pm} />
                ))}
                <div className="row">
                  Casts per round
                  <strong className="push">
                    {(data.cast_count / data.rounds.length).toFixed(2)}
                  </strong>
                </div>
                <Bars
                  counts={Object.fromEntries(
                    Object.entries(data.timings).map(([k, n]) => [
                      k,
                      Number((n / data.rounds.length).toFixed(2)),
                    ]),
                  )}
                  unit="/rd"
                />
              </section>
              <Board
                compact
                w={pm}
                game={map}
                heading={title(map.map) + " · utility"}
                points={data.points.filter(
                  (p) =>
                    p.kind === cast &&
                    gs.some(
                      (g) => g.map === map.map && p.rid.startsWith(g.gid + "."),
                    ),
                )}
              />
            </div>
          );
        })}
      </div>
    </>
  );
}
