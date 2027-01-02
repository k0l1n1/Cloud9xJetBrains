import { Agent, Skill } from "./agent-ui";
import { agentName, skillName } from "./agents";
import { useState, useEffect } from "react";
import { Board } from "./board";
import { calibration, compatible, inFrame } from "./coords";
import {
  type Point,
  type Game,
  type Workspace,
  type S,
  cast,
  kill,
  title,
  splitTime,
  useData,
  request,
  distinct,
} from "./lib";
import { gameLabel } from "./shared";
export function download(name: string, value: unknown) {
  const a = document.createElement("a");
  a.download = name + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function Difference({
  game,
  left,
  right,
  n,
  m,
}: {
  game: Game;
  left: Point[];
  right: Point[];
  n: number;
  m: number;
}) {
  const { project, url, status } = calibration(game);
  const [failed, fail] = useState("");
  const art = url && failed !== url;
  const bins = new Map<number, number>();
  for (const [set, divisor] of [
    [left, -n],
    [right, m],
  ] as const)
    for (const p of set) {
      if (!divisor || p.x == null || p.y == null || p.kind !== cast) continue;
      const [x, y] = project(p.x, p.y);
      if (!inFrame([x, y])) continue;
      const k = Math.floor(x * 24) + 24 * Math.floor(y * 24);
      bins.set(k, (bins.get(k) || 0) + 1 / divisor);
    }
  const peak = Math.max(0.001, ...Array.from(bins.values()).map(Math.abs));
  if (!n || !m || !bins.size)
    return <p>Insufficient located casts for this contrast.</p>;
  return (
    <figure className="delta">
      <svg
        viewBox="0 0 240 240"
        role="img"
        aria-label="Cast density difference"
      >
        {art && (
          <image
            width="240"
            height="240"
            href={url}
            onError={() => fail(url)}
            opacity=".52"
          />
        )}
        {Array.from(bins, ([k, v]) => (
          <rect
            key={k}
            x={(k % 24) * 10}
            y={Math.floor(k / 24) * 10}
            width={10}
            height={10}
            fill={v > 0 ? "#38bdf8" : "#fb7185"}
            opacity={Math.sqrt(Math.abs(v) / peak)}
          >
            <title>{v.toFixed(3)} casts per round</title>
          </rect>
        ))}
      </svg>
      <figcaption>
        Cast change per round ·{" "}
        <span className="blue">Blue more in second</span> ·{" "}
        <span className="rose">Rose more in first</span> · peak{" "}
        {peak.toFixed(2)} ·{" "}
        {art ? status : url ? "Artwork failed · coordinate grid" : status}
      </figcaption>
    </figure>
  );
}
export function InspectRounds({
  w,
  refs,
  events = [],
  beside = "",
}: {
  w: Workspace;
  refs: string[];
  events?: string[];
  beside?: string;
}) {
  const [chosen, pick] = useState(""),
    [other, pair] = useState(beside),
    [mode, swap] = useState("Side by side"),
    [sec, seek] = useState(600),
    [playing, run] = useState(false),
    [pid, player] = useState(""),
    [agent, role] = useState(""),
    [event, mark] = useState(""),
    [rev, refresh] = useState(0);
  const rid = refs.includes(chosen) ? chosen : refs[0];
  const a = useData<S["Replay"]>(rid ? "/evidence/" + rid : ""),
    b = useData<S["Replay"]>(other ? "/evidence/" + other : ""),
    notes = useData<Record<string, S["Note"]>>("/notes", rev);
  const left = a.data,
    right = b.data;
  const same = left && right && compatible(left.game, right.game);
  const start = Math.floor(
    Math.min(0, left?.events[0]?.sec ?? 0, right?.events[0]?.sec ?? 0),
  );
  const end = Math.ceil(
    Math.max(1, left?.events.at(-1)?.sec ?? 1, right?.events.at(-1)?.sec ?? 1),
  );
  const clock = Math.min(end, Math.max(start, sec));
  useEffect(() => {
    if (!playing || clock >= end) return;
    const timer = setInterval(() => seek((v) => Math.min(end, v + 0.25)), 125);
    return () => clearInterval(timer);
  }, [playing, end, clock]);
  const gs = new Map(w.c.games.map((g) => [g.gid, g]));
  function label(id: string) {
    const g = gs.get(id.split(".")[0]);
    return g
      ? g.date +
          " · " +
          Object.values(g.teams).join(" / ") +
          " · " +
          title(g.map) +
          " R" +
          id.split(".")[1]
      : id;
  }
  const choices = Array.from(
    new Set([...refs, ...w.a.rounds.map((r) => r.rid)]),
  );
  function visible(r: S["Replay"]) {
    return r.events.filter(
      (e) =>
        e.sec <= clock &&
        (e.kind === cast || e.kind === kill) &&
        (!pid || e.actor === pid) &&
        (!agent ||
          r.players.some((p) => p.pid === e.actor && p.agent === agent)),
    );
  }
  const selected = new Set(events);
  const list = left?.events.filter((e) => selected.has(e.eid)) || [];
  const ev =
    left?.events.find((e) => e.eid === event) ||
    list[0] ||
    left?.events.find((e) => e.kind === cast || e.kind === kill) ||
    left?.events[0];
  const people = [...(left?.players || []), ...(right?.players || [])];
  if (!rid) return <p>No recorded round.</p>;
  const boards = [left, right].filter((x): x is S["Replay"] => !!x);
  return (
    <section className="inspector pad stack">
      <div className="flex">
        <label>
          Evidence round
          <select
            value={rid}
            onChange={(e) => {
              pick(e.target.value);
              pair("");
              mark("");
              player("");
              role("");
              run(false);
              seek(600);
            }}
          >
            {refs.map((i) => (
              <option value={i} key={i}>
                {label(i)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Compare rounds
          <select
            value={other}
            onChange={(e) => {
              pair(e.target.value);
              swap("Side by side");
            }}
          >
            <option value="">Single round</option>
            {choices
              .filter((i) => i !== rid)
              .map((i) => (
                <option value={i} key={i}>
                  {label(i)}
                </option>
              ))}
          </select>
        </label>
      </div>
      {(a.error || b.error || notes.error) && (
        <p role="alert">{a.error || b.error || notes.error}</p>
      )}
      {left && ev ? (
        <>
          <div className="flex">
            <select
              aria-label="Evidence event"
              value={ev.eid}
              onChange={(e) => {
                mark(e.target.value);
                seek(left.events.find((x) => x.eid === e.target.value)!.sec);
                run(false);
              }}
            >
              {left.events.map((e) => (
                <option key={e.eid} value={e.eid}>
                  {selected.has(e.eid) ? "★ " : ""}
                  {splitTime(e.sec)} · {w.names[e.actor] || e.actor} · {e.kind}{" "}
                  · {w.names[e.target] || e.target}
                </option>
              ))}
            </select>
            <button className="primary" onClick={() => w.play(rid)}>
              Jump to replay
            </button>
          </div>
          <p>
            {ev.sec.toFixed(3)} s ·{" "}
            {left.players
              .filter((p) => p.pid === ev.actor)
              .map((p) => (
                <span key={p.pid}>
                  <Agent name={p.agent} /> {agentName(p.agent)}{" "}
                  {ev.kind === cast && (
                    <>
                      <Skill target={ev.target} owner={p.agent} />{" "}
                      {skillName(ev.target, p.agent)}
                    </>
                  )}
                </span>
              ))}{" "}
            ·{" "}
            {ev.kind === cast
              ? ev.quality === "ok"
                ? "Interpolated caster origin"
                : "Origin unavailable"
              : "Historical event"}{" "}
            · {ev.eid}
          </p>
          <details open={!!other}>
            <summary>Open tactical map</summary>
            <div className="flex">
              <select
                aria-label="Compare player"
                value={pid}
                onChange={(e) => player(e.target.value)}
              >
                <option value="">All players</option>
                {distinct(people.map((p) => p.pid)).map((i) => (
                  <option key={i} value={i}>
                    {w.names[i]} · {i}
                  </option>
                ))}
              </select>
              <select
                aria-label="Compare agent"
                value={agent}
                onChange={(e) => role(e.target.value)}
              >
                <option value="">All agents</option>
                {distinct(people.map((p) => p.agent)).map((i) => (
                  <option key={i} value={i}>
                    {agentName(i)}
                  </option>
                ))}
              </select>
              {right && !same && (
                <small>
                  Different or unsupported coordinate frames · side by side only
                </small>
              )}
              {right && same && (
                <select
                  aria-label="Comparison mode"
                  value={mode}
                  onChange={(e) => swap(e.target.value)}
                >
                  {["Side by side", "Overlay", "Difference"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              )}
              <button
                className="btn"
                onClick={() => {
                  if (clock >= end) {
                    seek(start);
                    run(true);
                  } else run(!playing);
                }}
              >
                {playing && clock < end ? "Pause" : "Play"} synchronized
              </button>
              <strong>{clock.toFixed(1)}s</strong>
              <input
                type="range"
                aria-label="Synchronized time"
                min={start}
                max={end}
                step=".25"
                value={clock}
                onChange={(e) => {
                  run(false);
                  seek(+e.target.value);
                }}
              />
            </div>
            {right && same && mode === "Difference" ? (
              <Difference
                left={visible(left)}
                right={visible(right)}
                n={1}
                m={1}
                game={left.game}
              />
            ) : right && same && mode === "Overlay" ? (
              <Board
                w={w}
                lockMap
                game={left.game}
                points={[...visible(left), ...visible(right)]}
                heading="Both rounds"
              />
            ) : (
              <div className={right ? "twins" : ""}>
                {boards.map((r) => (
                  <Board
                    key={r.rid}
                    w={w}
                    game={r.game}
                    lockMap
                    points={visible(r)}
                    heading={title(r.game.map) + " · R" + r.rid.split(".")[1]}
                  />
                ))}
              </div>
            )}
            <small>
              Seconds from freeze end · casts interpolated · kills recorded ·
              missing positions omitted. Density combines observations.
            </small>
          </details>
          {notes.data && (
            <RoundNote
              key={rid + ev.eid + rev}
              rid={rid}
              ev={ev}
              original={notes.data[rid]}
              saved={() => refresh(rev + 1)}
            />
          )}
          <button
            className="link"
            onClick={() =>
              download("round-summary", {
                round: label(rid),
                event: ev.kind,
                second: ev.sec,
                scope: gameLabel(left.game, w.f.team),
              })
            }
          >
            Export private summary
          </button>
        </>
      ) : (
        !a.error && <span role="status">Loading evidence…</span>
      )}
    </section>
  );
}
function RoundNote({
  rid,
  ev,
  original,
  saved,
}: {
  rid: string;
  ev: Point;
  original?: S["Note"];
  saved: () => void;
}) {
  const [note, edit] = useState(original?.text || ""),
    [status, set] = useState("");
  async function save(pin: boolean) {
    try {
      await request("/notes/" + rid, "PUT", {
        text:
          note +
          (pin && !note.includes(ev.eid)
            ? "\n" + ev.kind + " · " + ev.sec + " s · " + ev.eid
            : ""),
        bookmarked: pin || !!original?.bookmarked,
      });
      saved();
    } catch (e) {
      set(String(e));
    }
  }
  return (
    <div className="flex">
      <input
        aria-label="Evidence note"
        value={note}
        placeholder="Coaching note"
        onChange={(e) => edit(e.target.value)}
      />
      <button className="btn" onClick={() => save(false)}>
        Save note
      </button>
      <button className="btn" onClick={() => save(true)}>
        {original?.bookmarked ? "Bookmarked · add event" : "Bookmark event"}
      </button>
      {status}
    </div>
  );
}
