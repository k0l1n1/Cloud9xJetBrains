import { Skill } from "./agent-ui";
import { skillName } from "./agents";
import { useEffect, useState, useMemo } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
  Bookmark,
} from "lucide-react";
import {
  Workspace,
  S,
  useData,
  request,
  cast,
  kill,
  title,
  splitTime,
} from "./lib";
import { Board } from "./board";
import { checkpoints } from "./reducer";
import { Select, Empty, Agent, gameLabel } from "./shared";
type Props = { w: Workspace; rid: string; set: (id: string) => void };
export function Review(props: Props) {
  const [rev, update] = useState(0);
  const { data, error } = useData<S["Replay"]>("/evidence/" + props.rid, rev);
  const notes = useData<Record<string, S["Note"]>>("/notes", rev);
  return data && notes.data ? (
    <Player key={props.rid} {...props} data={data} notes={notes.data} />
  ) : (
    <Empty>
      {error || notes.error || "Loading replay…"}
      {(error || notes.error) && (
        <button onClick={() => update(rev + 1)}>Retry</button>
      )}
    </Empty>
  );
}
function Player({
  w,
  rid,
  set,
  data,
  notes,
}: Props & { data: S["Replay"]; notes: Record<string, S["Note"]> }) {
  const { events, game, players } = data,
    first = events[0].sec,
    last = events.at(-1)!.sec;
  const [sec, seek] = useState(first),
    [running, run] = useState(false),
    [speed, rate] = useState(1),
    [limit, manual] = useState<number>(),
    [filter, show] = useState("all");
  const [note, edit] = useState(notes[rid]?.text || ""),
    [saved, mark] = useState(notes[rid]?.bookmarked || false),
    [message, setMessage] = useState("");
  async function persist(bookmarked: boolean) {
    try {
      await request("/notes/" + rid, "PUT", { text: note, bookmarked });
      mark(bookmarked);
      setMessage("Saved locally");
    } catch (e) {
      setMessage(String(e));
    }
  }
  const count = limit ?? events.filter((e) => e.sec <= sec).length;
  const read = useMemo(() => checkpoints(events), [events]),
    frame = read(count);
  const rounds = Object.values(game.scores).reduce((a, b) => a + b, 0),
    n = +rid.split(".")[1];
  useEffect(() => {
    if (!running) return;
    const start = performance.now(),
      origin = sec;
    const timer = setInterval(() => {
      const v = origin + ((performance.now() - start) * speed) / 1000;
      seek(Math.min(last, v));
      if (v >= last) run(false);
    }, 48);
    return () => clearInterval(timer);
    // Anchor to the position at play / speed change, ignoring subsequent ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, speed, last]);
  function step(i: number) {
    run(false);
    manual(i);
    seek(events[i - 1].sec);
  }
  const visible = events
    .slice(0, count)
    .filter(
      (e) =>
        filter === "all" ||
        e.kind === filter ||
        (filter === "spike" && /bomb|spike/i.test(e.kind)),
    )
    .reverse();
  const choices = Object.fromEntries(
    w.games.map((g) => [g.gid, gameLabel(g, w.f.team)]),
  );
  const bookmarks = Object.fromEntries(
    Object.keys(notes)
      .filter((k) => k !== rid && notes[k].bookmarked)
      .map((k) => {
        const g = w.c.games.find((g) => g.gid === k.split(".")[0]);
        return [
          k,
          (g ? g.date + " " + title(g.map) : "Unknown") +
            " R" +
            k.split(".")[1],
        ];
      }),
  );
  return (
    <>
      <div className="filters flex">
        <Select
          name="Game"
          options={{ ...choices, [game.gid]: gameLabel(game, w.f.team) }}
          value={game.gid}
          change={(v) => set(v + ".1")}
        />
        <button
          className="btn"
          title="Previous round"
          disabled={n === 1}
          onClick={() => set(game.gid + "." + (n - 1))}
        >
          <ChevronLeft size={16} />
        </button>
        <Select
          name="Replay round"
          options={Object.fromEntries(
            Array.from({ length: rounds }, (_, i) => [
              i + 1,
              "Round " + (i + 1),
            ]),
          )}
          value={n}
          change={(v) => set(game.gid + "." + v)}
        />
        <button
          className="btn"
          title="Next round"
          disabled={n === rounds}
          onClick={() => set(game.gid + "." + (n + 1))}
        >
          <ChevronRight size={16} />
        </button>
        {Object.keys(bookmarks).length > 0 && (
          <Select
            name="Bookmarks"
            options={bookmarks}
            empty="Bookmarks"
            change={(v) => v && w.play(v)}
          />
        )}
        <button
          className="btn push"
          aria-pressed={saved}
          onClick={() => persist(!saved)}
        >
          <Bookmark size={15} />
          {saved ? "Bookmarked" : "Bookmark"}
        </button>
      </div>
      <div className="grid">
        <div className="stack">
          <Board
            players
            detail
            game={game}
            w={w}
            heading={Object.entries(game.teams)
              .map(
                ([id, t]) =>
                  t + " " + (data.score[id] + Number(frame.winner === id)),
              )
              .join("   ·   ")}
            points={Object.values(frame.positions).filter(
              (e) => sec - e.sec < 4 && frame.alive[e.actor] !== false,
            )}
          />
          <section className="panel pad stack controls">
            <small>Events · gray cast / rose kill / gold objective</small>
            <div className="moments">
              {events.map((e, i) => {
                const flag = /bomb|spike/i.test(e.kind);
                return e.kind === cast || e.kind === kill || flag ? (
                  <button
                    key={e.eid}
                    className={
                      flag ? "objective" : e.kind === kill ? "frag" : ""
                    }
                    style={{
                      left:
                        (100 * (e.sec - first)) /
                          Math.max(0.001, last - first) +
                        "%",
                    }}
                    title={e.kind + " · " + splitTime(e.sec)}
                    aria-label={"Jump to " + e.kind + " " + i}
                    onClick={() => step(i + 1)}
                  />
                ) : null;
              })}
            </div>
            <input
              aria-label="Seek"
              type="range"
              min={first}
              max={last}
              step=".001"
              value={sec}
              onChange={(e) => {
                run(false);
                manual(undefined);
                seek(+e.target.value);
              }}
            />
            <div className="flex">
              <button title="Restart" onClick={() => step(1)}>
                <RotateCcw />
              </button>
              <button
                title="Previous event"
                disabled={count <= 1}
                onClick={() => step(count - 1)}
              >
                <SkipBack />
              </button>
              <button
                className="primary"
                aria-label={running ? "Pause" : "Play"}
                onClick={() => {
                  if (sec >= last) seek(first);
                  manual(undefined);
                  run(!running);
                }}
              >
                {running ? <Pause /> : <Play />}
              </button>
              <button
                title="Next event"
                disabled={count >= events.length}
                onClick={() => step(count + 1)}
              >
                <SkipForward />
              </button>
              <strong>{splitTime(sec)}</strong>
              <Select
                name="Speed"
                value={speed}
                options={Object.fromEntries(
                  [0.5, 1, 2, 5, 10].map((n) => [n, n + "×"]),
                )}
                change={(v) => rate(+v)}
              />
            </div>
            <small>
              Clock relative to freeze end · actor observations persist for four
              seconds. No movement interpolation.
            </small>
          </section>
        </div>
        <section className="panel">
          <header>
            <h2>Event feed</h2>
            <div className="push">
              <Select
                name="Event type"
                value={filter}
                options={{
                  all: "All events",
                  [cast]: "Utility",
                  [kill]: "Kills",
                  spike: "Spike",
                }}
                change={show}
              />
            </div>
          </header>
          <div className="scroll tallList">
            {visible.map((e) => (
              <button
                key={e.eid}
                className="row"
                onClick={() => step(events.indexOf(e) + 1)}
              >
                <small>{splitTime(e.sec)}</small>
                <div>
                  <b>
                    {e.kind.startsWith("team-")
                      ? game.teams[e.actor]
                      : e.kind.startsWith("player-")
                        ? w.names[e.actor]
                        : "Round"}
                  </b>
                  <small>
                    {e.kind === cast ? (
                      <>
                        <Skill
                          target={e.target}
                          owner={players.find((p) => p.pid === e.actor)?.agent}
                        />{" "}
                        {skillName(e.target)}
                      </>
                    ) : e.kind === kill ? (
                      "Killed " +
                      w.names[e.target] +
                      " · " +
                      (e.weapon || "Unknown weapon")
                    ) : (
                      title(e.kind)
                    )}{" "}
                  </small>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
      <div className="grid">
        <section className="panel">
          <header>
            <h2>Player status</h2>
            <small>Freeze-end weapons</small>
          </header>
          {players.map((p) => (
            <div key={p.pid} className="row">
              <Agent name={p.agent} />
              <b>{p.name}</b>
              <small>{game.teams[p.team]}</small>
              <span className="push">
                {frame.freezeEnded
                  ? (p.items
                      ?.filter((i) => ["operator", "odin"].includes(i))
                      .join(", ") ?? "Unknown")
                  : ""}
              </span>
              {frame.alive[p.pid] === false ? "Eliminated" : "Alive"}
            </div>
          ))}
        </section>
        <section className="panel pad stack">
          <h2>Coach notes</h2>
          <textarea
            aria-label="Round notes"
            maxLength={5000}
            value={note}
            onChange={(e) => {
              edit(e.target.value);
              setMessage("");
            }}
          />
          <button className="primary" onClick={() => persist(saved)}>
            Save notes
          </button>
          <small role="status">{message}</small>
        </section>
      </div>
    </>
  );
}
