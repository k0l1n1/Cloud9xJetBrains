import { ArrowUpRight, ClipboardPlus } from "lucide-react";
import { Agent, Skill } from "./agent-ui";
import { agentName, skillName } from "./agents";
import {
  benched,
  moved,
  doubtful,
  period,
  spot,
  top,
  value,
  type Finding,
  type Profile,
  type Task,
} from "./brief";
import { calibration, inFrame, type XY } from "./coords";
import { title, type Game } from "./lib";
import "./signature.css";

export type Show = (proof: {
  name: string;
  ids: string[];
  events?: string[];
  detail?: string;
  /** Round to open beside the first one. */
  pair?: string;
}) => void;
export const pct = (v: number) => Math.round(v * 100) + "%";
export const sides: Record<string, string> = {
  attacker: "Attack",
  defender: "Defense",
};
export const heading = (f: { kind: string; title: string; agent: string }) =>
  f.kind === "Operator"
    ? "Operator"
    : f.title
        .split(" → ")
        .map((t) => {
          const name = skillName(t.split(" · ")[0], f.agent);
          return /^[A-Z]+$/.test(name) ? title(name.toLowerCase()) : name;
        })
        .join(" → ");
const middle = (v: number[]) =>
  [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/** Cropped reference map. Dots are recorded player positions, never landings. */
export function SpotMap({
  game,
  points,
  label,
}: {
  game: Game;
  points: { x?: number | null; y?: number | null }[];
  label: string;
}) {
  const cal = calibration(game);
  const dots = points
    .filter((e) => e.x != null && e.y != null)
    .map((e) => cal.project(e.x!, e.y!))
    .filter(inFrame);
  if (!cal.art || !dots.length) return null;
  const at = [0, 1].map((i) => middle(dots.map((d) => d[i])));
  // Keep the nearest site letter in frame so the spot can be placed at a glance.
  const site = Object.values(cal.sites)
    .map(([x, y]) => cal.project(x, y))
    .sort(
      (a, b) =>
        Math.hypot(a[0] - at[0], a[1] - at[1]) -
        Math.hypot(b[0] - at[0], b[1] - at[1]),
    )[0];
  const [cx, cy] = at.map((v, i) => (site ? (v + site[i]) / 2 : v));
  const reach = dots
    .map(([u, v]) => Math.max(Math.abs(u - cx), Math.abs(v - cy)))
    .sort((a, b) => a - b)[Math.floor((dots.length - 1) * 0.9)];
  const apart = site
    ? Math.max(Math.abs(site[0] - cx), Math.abs(site[1] - cy))
    : 0;
  const size = Math.min(1, Math.max(0.4, reach * 2.3, apart * 2 + 0.14));
  const left = Math.min(1 - size, Math.max(0, cx - size / 2)),
    up = Math.min(1 - size, Math.max(0, cy - size / 2));
  const k = (v: number) => v * 1000;
  return (
    <svg
      className="spotMap"
      role="img"
      aria-label={label}
      viewBox={[left, up, size, size].map(k).join(" ")}
    >
      <image href={cal.url} width="1000" height="1000" opacity="0.5" />
      {dots.map(([u, v], i) => (
        <circle key={i} cx={k(u)} cy={k(v)} r={k(size) * 0.022} />
      ))}
      {Object.entries(cal.sites).map(([name, [x, y]]) => {
        const [u, v] = cal.project(x, y) as XY;
        return (
          <text key={name} x={k(u)} y={k(v)} fontSize={k(size) * 0.085}>
            {name}
          </text>
        );
      })}
    </svg>
  );
}

function Versus({ f, team }: { f: Finding; team: string }) {
  const rate = f.hits / f.total,
    peer = f.peer;
  return (
    <div className="versus">
      <div>
        <strong>{pct(rate)}</strong>
        <span>
          {team} · {f.hits}/{f.total} rounds
        </span>
        <i style={{ width: pct(rate) }} />
      </div>
      {peer?.rate != null ? (
        <div className="others">
          <strong>{pct(peer.rate)}</strong>
          <span>
            Average of {peer.teams} other teams on {agentName(f.agent)}
          </span>
          <i style={{ width: pct(peer.rate) }} />
        </div>
      ) : (
        <p>Too few other teams to compare. Repetition only.</p>
      )}
    </div>
  );
}

function OperatorRead({
  p,
  team,
  game,
  show,
}: {
  p: Profile;
  team: string;
  game: Game;
  show: Show;
}) {
  const a = [...p.players].sort((x, y) => y.held.length - x.held.length)[0];
  if (!a?.held.length) return null;
  const kills = p.points.filter(
    (e) => e.weapon === "operator" && e.actor === a.id,
  );
  const onDefense = kills.filter((e) => p.rounds[e.rid]?.side === "defender");
  const shots = onDefense.length >= 5 ? onDefense : kills;
  const bands = [
    ["0–20s", 0, 20],
    ["20–40s", 20, 40],
    ["40–60s", 40, 60],
    ["60s+", 60, Infinity],
  ] as const;
  const counted = bands.map(
    ([name, from, to]) =>
      [name, shots.filter((e) => e.sec >= from && e.sec < to)] as const,
  );
  const peak = counted.reduce((m, c) => (c[1].length > m[1].length ? c : m));
  return (
    <section className="panel opRead">
      <div>
        <span className="eyebrow">Operator profile</span>
        <h3>
          {a.name} holds it most · {a.held.length}/{a.known} rounds
        </h3>
        <p>
          {shots.length >= 5
            ? peak[1].length * 2 >= shots.length
              ? `${pct(peak[1].length / shots.length)} of ${shots === onDefense ? "defensive " : ""}Operator kills came at ${peak[0]} (${peak[1].length}/${shots.length}).`
              : `No fixed timing. ${shots.length} ${shots === onDefense ? "defensive " : ""}Operator kills are spread across the round.`
            : `Only ${shots.length} Operator kills recorded. Too few to read a timing habit.`}{" "}
          Dots show where {a.name} stood for each kill.
        </p>
        <button
          className="btn"
          onClick={() =>
            show({
              name: "Operator held · " + a.name,
              ids: a.held,
              detail: team + " · Operator in inventory at freeze end.",
            })
          }
        >
          Watch Operator rounds <ArrowUpRight size={14} />
        </button>
      </div>
      <div className="bands">
        {counted.map(([name, rows]) => (
          <button
            key={name}
            disabled={!rows.length}
            aria-label={`Operator kills ${name} · ${rows.length}`}
            onClick={() =>
              show({
                name: `${a.name} · Operator kills ${name}`,
                ids: Array.from(new Set(rows.map((e) => e.rid))),
                events: rows.map((e) => e.eid),
              })
            }
          >
            <b>{rows.length}</b>
            <i
              style={{
                height: (shots.length ? rows.length / shots.length : 0) * 74,
              }}
            />
            <small>{name}</small>
          </button>
        ))}
      </div>
      <SpotMap
        game={game}
        points={shots}
        label={"Operator kill positions for " + a.name}
      />
    </section>
  );
}

export function Signatures({
  p,
  game,
  names,
  self,
  rival,
  tasks,
  show,
  plan,
  practice,
  intend,
  openPlanner,
  dates,
  scouted,
  detailed,
}: {
  scouted: boolean;
  /** Analyst mode shows the full evidence without a click. */
  detailed: boolean;
  p: Profile;
  game: Game;
  names: Record<string, string>;
  self: boolean;
  rival: string;
  tasks: Record<string, Task>;
  show: Show;
  plan: (f: Finding) => { action: string };
  practice: (f: Finding) => void;
  intend: (f: Finding) => void;
  openPlanner: () => void;
  dates: string;
}) {
  const team = game.teams[p.team];
  const cards = top(p, tasks).slice(0, 3);
  const compared = cards.some((f) => f.peer?.rate != null);
  const dropped = moved(p);
  const habits = cards.length === 1 ? "1 habit" : cards.length + " habits";
  return (
    <section className="synopsis signatures" data-part>
      <span className="eyebrow">
        {self ? "How opponents can read us" : "Scouting report"} · {dates}
      </span>
      <h2>
        {!cards.length
          ? `No clear habit for ${team}’s current roles on ${title(game.map)}`
          : compared
            ? `${habits} set ${team} apart on ${title(game.map)}`
            : `${habits} ${team} repeats on ${title(game.map)}`}
      </h2>
      <p>
        {p.series.length} series · {Object.keys(p.rounds).length} rounds.{" "}
        {compared
          ? "Normal play for the agent is filtered out by comparing with other teams on the same map and side."
          : "Not enough other teams to tell a habit from normal play."}
      </p>
      <div className="signatureGrid">
        {cards.map((f) => {
          const lost = f.refs.filter((r) => !p.rounds[r]?.win);
          const task = tasks[f.pattern_id];
          const picked = new Set(f.events);
          return (
            <article className="panel signature" key={f.pattern_id}>
              <header>
                <Agent name={f.agent} size={34} />
                <div>
                  <small>
                    {names[f.player]} · {agentName(f.agent)} · {sides[f.side]}
                  </small>
                  <h3>
                    <Skill target={f.title.split(" · ")[0]} owner={f.agent} />
                    {heading(f)}
                  </h3>
                </div>
              </header>
              <SpotMap
                game={game}
                points={p.points.filter((e) => picked.has(e.eid))}
                label={`Where ${names[f.player]} stood · ${f.title}`}
              />
              <p className="where">{spot(f)}</p>
              <Versus f={f} team={team} />
              <div className="drill">
                <b>{doubtful(f) && !self ? f.alternative : plan(f).action}</b>
                {self && task?.review === "Intentional" && (
                  <p>Marked intentional. Keep a second option ready.</p>
                )}
                {f.answer && !self && (
                  <p>
                    {rival} can use {f.answer.name}’s {f.answer.skill}. Cast in{" "}
                    {f.answer.hits}/{f.answer.total} {f.answer.agent} rounds on{" "}
                    {sides[f.answer.side].toLowerCase()} here.{" "}
                    <button
                      className="link"
                      onClick={() =>
                        show({
                          name: `${f.answer!.name} · ${f.answer!.skill}`,
                          ids: f.answer!.refs,
                          detail:
                            "Our own history with this ability. Use shows familiarity, not a proven counter.",
                        })
                      }
                    >
                      Check our rounds
                    </button>
                  </p>
                )}
              </div>
              <details className="why" open={detailed}>
                <summary>
                  Why trust this?{f.status ? " · " + f.status : ""}
                </summary>
                <dl className="check">
                  <div>
                    <dt>Earlier</dt>
                    <dd>
                      {value(f.discovery)}
                      <small>{period(f.discovery, p)}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>Recent</dt>
                    <dd>
                      {f.validation.total ? (
                        <>
                          {value(f.validation)}
                          <small>{period(f.validation, p)}</small>
                        </>
                      ) : (
                        "No recent series to check"
                      )}
                    </dd>
                  </div>
                </dl>
                {f.basis && !self && (
                  <p>
                    {doubtful(f)
                      ? "Past rounds do not favor answering here directly."
                      : f.basis + "."}
                  </p>
                )}
                {f.tried && !self && f.tried.used > 0 && (
                  <p>
                    Opponents then used suitable utility within 20 m in{" "}
                    {f.tried.used} rounds and won {f.tried.won}. With no such
                    cast recorded they won {f.tried.rest_won}/{f.tried.rest}.{" "}
                    {!f.basis?.startsWith("Past rounds") &&
                      "That gap could be chance. "}
                    <button
                      className="link"
                      onClick={() =>
                        show({
                          name: "Answered nearby · " + f.title,
                          ids: f.tried!.refs,
                          events: f.tried!.events,
                          detail:
                            "Opponents used suitable utility from within 20 m of the spot. Teams choose when to answer, so this is not proof of cause.",
                        })
                      }
                    >
                      Watch answers
                    </button>
                  </p>
                )}
              </details>
              <footer>
                <button
                  className="btn"
                  onClick={() =>
                    show({
                      name: f.title + " · " + value(f),
                      ids: f.refs,
                      events: f.events,
                      detail: f.interpretation,
                    })
                  }
                >
                  Watch rounds <ArrowUpRight size={14} />
                </button>
                <button
                  className="btn"
                  disabled={!lost.length}
                  onClick={() =>
                    show({
                      name: "Rounds lost with this habit · " + f.title,
                      ids: lost,
                      events: f.events,
                      detail: `Rounds ${team} lost while showing this habit. The habit may not be why they lost.`,
                    })
                  }
                >
                  Rounds lost ({lost.length})
                </button>
                <button
                  className="btn"
                  onClick={() => (task?.status ? openPlanner() : practice(f))}
                >
                  <ClipboardPlus size={14} />
                  {task?.status ? "In practice plan" : "Practice this"}
                </button>
                {self && (
                  <button
                    className="btn"
                    aria-pressed={task?.review === "Intentional"}
                    onClick={() => intend(f)}
                  >
                    Intentional
                  </button>
                )}
              </footer>
            </article>
          );
        })}
      </div>
      {!!dropped.length && (
        <div className="panel dropped">
          <b>
            Lower priority. {team} used these less lately, or the player has
            changed role.
          </b>
          {dropped.map((f) => (
            <button
              key={f.pattern_id}
              className="row"
              onClick={() =>
                show({
                  name: "Earlier habit · " + f.title,
                  ids: f.refs,
                  events: f.events,
                })
              }
            >
              <Agent name={f.agent} size={22} />
              {names[f.player]} · {heading(f)} · {sides[f.side]}
              {" · " + spot(f)}
              <span className="push">
                {benched(f) ? (
                  `Role not used in the last ${f.idle === 1 ? "series" : f.idle + " series"}`
                ) : (
                  <>
                    {f.status ? f.status + " · " : ""}Earlier {f.discovery.hits}
                    /{f.discovery.total} → recent {f.validation.hits}/
                    {f.validation.total}
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
      {!scouted && <OperatorRead p={p} team={team} game={game} show={show} />}
    </section>
  );
}
