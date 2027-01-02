import { useEffect, useState } from "react";
import { ArrowUpRight, ScanSearch } from "lucide-react";
import { Agent } from "./agent-ui";
import type { Scope, Scouted, Holder, TeamScout } from "./brief";
import { SpotMap, type Show } from "./signature";
import { request, splitTime, title, type Game, type Workspace } from "./lib";
import "./scout.css";

const pct = (n: number, d: number) =>
  d ? Math.round((100 * n) / d) + "%" : "—";
const zones = ["Forward", "On site", "Deep"] as const;
const sideName: Record<string, string> = {
  defender: "Defense",
  attacker: "Attack",
};

/** One plain sentence. Percentages need ten observed rounds in a window. */
export function read(h: Holder, side: string) {
  const s = h.sides.find((x) => x.side === side);
  const usable = (s?.windows ?? []).filter((w) => w.observed >= 10);
  if (!s?.hits) return `${h.name} has no Operator rounds on this side.`;
  if (!usable.length)
    return `Only ${s.hits} Operator rounds. Too few recorded positions to call a setup.`;
  const part = (w: (typeof usable)[number]) =>
    `${pct(w.zones.Forward || 0, w.observed)} at ${w.name} (${w.zones.Forward || 0}/${w.observed})`;
  const first = usable[0],
    last = usable[usable.length - 1];
  return usable.length === 1
    ? `${h.name} was first seen forward of the site in ${part(first)}.`
    : `${h.name} was first seen forward of the site in ${part(first)} and ${part(last)}.`;
}

export function OperatorSetup({
  data,
  team,
  game,
  show,
}: {
  data: TeamScout;
  team: string;
  game: Game;
  show: Show;
}) {
  const [wide, widen] = useState(
    () => (data.operator.holders[0]?.hits ?? 0) < 30,
  );
  const [who, pick] = useState(""),
    [side, turn] = useState("defender");
  const o = wide ? data.everywhere : data.operator;
  const h = o.holders.find((x) => x.player === who) ?? o.holders[0];
  const part = h?.sides.find((x) => x.side === side);
  const marks = part?.windows.flatMap((w) => w.marks) ?? [];
  const runs: [string, string, string[]][] = [
    ["Kept it", "Survived and held it again next round", o.runs.kept ?? []],
    [
      "Got another",
      "Died, then held one again next round",
      o.runs.regained ?? [],
    ],
    ["Another player", "A teammate held one next round", o.runs.moved ?? []],
    ["Team without", "Nobody held one next round", o.runs.gone ?? []],
  ];
  return (
    <section className="panel pad stack opSetup" id="operator-setup">
      <div className="flex">
        <h2>Operator setup</h2>
        <div className="flex push">
          <button
            className="btn"
            aria-pressed={!wide}
            onClick={() => widen(false)}
          >
            {title(game.map)} only
          </button>
          <button
            className="btn"
            aria-pressed={wide}
            onClick={() => widen(true)}
          >
            All maps
          </button>
        </div>
      </div>
      {!h ? (
        <p>{team} held no Operator at freeze end in this sample.</p>
      ) : (
        <>
          <div className="flex">
            {o.holders.slice(0, 4).map((x) => (
              <button
                key={x.player}
                className="btn"
                aria-pressed={x === h}
                onClick={() => pick(x.player)}
              >
                {Object.keys(x.agents).map((a) => (
                  <Agent key={a} name={a} size={20} />
                ))}
                {x.name} · {x.hits}/{x.total}
              </button>
            ))}
            <div className="flex push">
              {["defender", "attacker"].map((k) => (
                <button
                  key={k}
                  className="btn"
                  aria-pressed={side === k}
                  onClick={() => turn(k)}
                >
                  {sideName[k]} {h.sides.find((x) => x.side === k)?.hits ?? 0}
                </button>
              ))}
            </div>
          </div>
          <p className="lead">{read(h, side)}</p>
          <div className={"setupGrid" + (wide ? " flat" : "")}>
            <table>
              <caption>
                First recorded position in each part of the round
              </caption>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Where</th>
                  <th scope="col">Seen</th>
                </tr>
              </thead>
              <tbody>
                {part?.windows.map((w) => (
                  <tr key={w.name}>
                    <th scope="row">{w.name}</th>
                    <td>
                      <div className="zones">
                        {zones.map((z) => {
                          const n = w.zones[z] || 0;
                          return n ? (
                            <button
                              key={z}
                              data-zone={z}
                              style={{ flexGrow: n }}
                              title={`${z} · ${n}/${w.observed}`}
                              aria-label={`${w.name} ${z} ${n} of ${w.observed}`}
                              onClick={() =>
                                show({
                                  name: `${h.name} · ${z} at ${w.name}`,
                                  ids: w.marks
                                    .filter((m) => m.zone === z)
                                    .map((m) => m.rid),
                                  events: w.marks
                                    .filter((m) => m.zone === z && m.eid)
                                    .map((m) => m.eid!),
                                  detail:
                                    "First recorded position in this part of the round while holding the Operator at freeze end.",
                                })
                              }
                            >
                              {n}
                            </button>
                          ) : null;
                        })}
                      </div>
                      {w.place && (
                        <button
                          className="link"
                          onClick={() =>
                            show({
                              name: `${h.name} · ${w.name} · ${w.place!.place}`,
                              ids: w.place!.refs,
                            })
                          }
                        >
                          Most often {w.place.place} ({w.place.rounds}/
                          {w.observed})
                        </button>
                      )}
                    </td>
                    <td>
                      {w.observed}/{part.hits}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!wide && (
              <SpotMap
                game={game}
                points={marks}
                label={`First recorded positions of ${h.name} with the Operator`}
              />
            )}
          </div>
          <div className="flex opLegend">
            {zones.map((z) => (
              <span key={z} data-zone={z}>
                {z}
              </span>
            ))}
            <small>
              Forward is at least 10 m closer to the attackers’ starting area
              than the nearest site. Deep is 10 m further away. Straight-line
              distance only, never a held angle. “Seen” counts Operator rounds
              with a recorded position in that window.
            </small>
          </div>
          <div className="runs">
            {runs.map(([name, detail, refs]) => (
              <button
                key={name}
                className="btn"
                disabled={!refs.length}
                title={detail}
                onClick={() =>
                  show({
                    name: "Next round · " + name,
                    ids: Array.from(new Set(refs)),
                    detail:
                      detail +
                      ". Inventory at freeze end. Purchases and transfers are not recorded.",
                  })
                }
              >
                <b>{refs.length}</b> {name}
                <small>{detail}</small>
              </button>
            ))}
          </div>
          <p>
            By team loadout ·{" "}
            {o.economy
              .filter((e) => e.total)
              .map((e) => `${e.name} ${e.hits}/${e.total}`)
              .join(" · ")}
            . Two Operators in {o.double} rounds. First duels won while holding
            it · {h.duels.hits}/{h.duels.total}.
          </p>
        </>
      )}
    </section>
  );
}

export function Situations({
  data,
  team,
  game,
  show,
}: {
  data: TeamScout;
  team: string;
  game: Game;
  show: Show;
}) {
  const s = data.sites;
  return (
    <section className="panel pad stack" id="situations">
      <h2>Round situations · {title(game.map)}</h2>
      <div className="scroll">
        <table className="situations">
          <thead>
            <tr>
              <th scope="col">Situation</th>
              <th scope="col">{team} won</th>
              <th scope="col">Other teams</th>
              <th scope="col">Review</th>
            </tr>
          </thead>
          <tbody>
            {data.situations.map((m) => {
              const won = new Set(m.refs);
              const lost = m.eligible.filter((r) => !won.has(r));
              const gap =
                m.peer != null && m.total >= 20 ? m.hits / m.total - m.peer : 0;
              return (
                <tr key={m.name}>
                  <th scope="row" title={m.formula}>
                    {m.name}
                    <small>{m.formula}</small>
                  </th>
                  <td>
                    {m.total ? (
                      <>
                        <b>{pct(m.hits, m.total)}</b> {m.hits}/{m.total}
                        {Math.abs(gap) >= 0.1 && (
                          <small>
                            {gap > 0 ? "▲ Above" : "▼ Below"} average
                          </small>
                        )}
                        {m.total < 20 && <small>Small sample</small>}
                      </>
                    ) : (
                      "No rounds"
                    )}
                  </td>
                  <td>
                    {m.peer == null
                      ? "Too few teams"
                      : `${Math.round(m.peer * 100)}% · ${m.teams} teams`}
                  </td>
                  <td>
                    <button
                      className="link"
                      disabled={!lost.length}
                      onClick={() =>
                        show({
                          name: m.name + " · rounds lost",
                          ids: lost,
                          detail: m.formula,
                        })
                      }
                    >
                      Rounds lost ({lost.length})
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        Plants · {s.planted}/{s.total} attack rounds.{" "}
        {s.sites.map((x) => (
          <button
            key={x.site}
            className="btn"
            onClick={() => show({ name: "Plants at " + x.site, ids: x.refs })}
          >
            {x.site} · {x.refs.length} · won {x.won} · median{" "}
            {splitTime(x.median)}
          </button>
        ))}
        {!!s.unknown && ` ${s.unknown} plants have no recorded site.`}
      </p>
    </section>
  );
}

export function Lineups({ data, team }: { data: TeamScout; team: string }) {
  const total = data.compositions.reduce((n, c) => n + c.maps, 0);
  return (
    <section className="panel pad stack" id="compositions">
      <h2>Lineups and agent pools</h2>
      {data.compositions.slice(0, 4).map((c) => (
        <div className="row lineup" key={c.agents.join()}>
          <span>
            {c.agents.map((a) => (
              <Agent key={a} name={a} size={26} />
            ))}
          </span>
          <span>
            {c.maps}/{total} maps · {c.wins} map wins · rounds {c.round_wins}/
            {c.rounds}
          </span>
          <small className="push">Last {c.last}</small>
        </div>
      ))}
      <p>
        Results also reflect the opponents faced. Agent pools below cover all
        maps for {team} under the same date and patch filters.
      </p>
      {data.pools.map((p) => (
        <div className="row lineup" key={p.player}>
          <b>{p.name}</b>
          <span>
            {p.agents.map((a) => (
              <span key={a.agent} title={`Last ${a.last}`}>
                <Agent name={a.agent} size={22} /> {a.maps}{" "}
              </span>
            ))}
          </span>
          <small className="push">{p.maps} maps</small>
        </div>
      ))}
    </section>
  );
}

type Match = {
  rid: string;
  team: string;
  name: string;
  versus: string;
  n: number;
  date: string;
  score: number;
  same: string[];
  apart: string[];
  win: boolean;
  plant: string | null;
  same_series: boolean;
};
type Found = { pool: number; matches: Match[]; won: number; missing: string[] };

/** Retrieval for one round in the evidence drawer. */
export function Similar({
  w,
  scope,
  ids,
  show,
}: {
  w: Workspace;
  scope: Scope;
  ids: string[];
  show: Show;
}) {
  const rounds = ids.slice(0, 60);
  const teamsOf = (rid: string) =>
    w.c.games.find((g) => g.gid === rid.split(".")[0])?.teams ?? {};
  const [rid, pick] = useState(rounds[0] ?? ""),
    [moment, at] = useState(20),
    [among, only] = useState(""),
    [outcome, ending] = useState("any"),
    [go, start] = useState(0);
  const [state, set] = useState<{ key: string; data?: Found; error?: string }>({
    key: "",
  });
  const teams = teamsOf(rid);
  const team =
    scope.opponent in teams
      ? scope.opponent
      : scope.team in teams
        ? scope.team
        : Object.keys(teams)[0];
  const body = JSON.stringify({
    rid,
    team,
    moment,
    outcome,
    ...(among ? { among } : {}),
  });
  useEffect(() => {
    if (!go || !rid) return;
    const ctrl = new AbortController();
    request<Found>("/similar", "POST", JSON.parse(body), ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) set({ key: body, data });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) set({ key: body, error: String(e) });
      });
    return () => ctrl.abort();
  }, [go, rid, body]);
  const ready = state.key === body ? state : undefined;
  const label = (id: string) => {
    const g = w.c.games.find((x) => x.gid === id.split(".")[0]);
    return `${g?.date ?? ""} · ${Object.values(g?.teams ?? {}).join(" vs ")} · R${id.split(".").pop()}`;
  };
  if (!rounds.length) return null;
  return (
    <details className="pad similar">
      <summary>
        <ScanSearch size={15} /> Find similar rounds
      </summary>
      <div className="flex">
        <select
          aria-label="Round to match"
          value={rid}
          onChange={(e) => pick(e.target.value)}
        >
          {rounds.map((id) => (
            <option key={id} value={id}>
              {label(id)}
            </option>
          ))}
        </select>
        <select
          aria-label="Decision point"
          value={moment}
          onChange={(e) => at(Number(e.target.value))}
        >
          <option value={0}>At freeze end</option>
          <option value={20}>After 20 seconds</option>
          <option value={40}>After 40 seconds</option>
        </select>
        <select
          aria-label="Search among"
          value={among}
          onChange={(e) => only(e.target.value)}
        >
          <option value="">All teams</option>
          {[scope.opponent, scope.team].map((id) => (
            <option key={id} value={id}>
              {w.c.games.find((g) => id in g.teams)?.teams[id] ?? id}
            </option>
          ))}
        </select>
        <select
          aria-label="Round result"
          value={outcome}
          onChange={(e) => ending(e.target.value)}
        >
          <option value="any">Won or lost</option>
          <option value="won">Rounds won</option>
          <option value="lost">Rounds lost</option>
        </select>
        <button className="primary" onClick={() => start(go + 1)}>
          Find rounds
        </button>
      </div>
      <p>
        Compares utility, positions, economy, agents and player count up to the
        chosen moment for {teams[team] ?? "the team"}. Results after that moment
        are never compared. A match is an example to watch, not a forecast.
      </p>
      {!!go && !ready && <p role="status">Searching rounds on this map…</p>}
      {ready?.error && <p role="alert">{ready.error}</p>}
      {ready?.data && !ready.data.matches.length && (
        <p>No comparable rounds for these choices.</p>
      )}
      {ready?.data?.matches.map((m) => (
        <article className="match" key={m.rid + m.team}>
          <div>
            <b>
              {m.name} vs {m.versus} · R{m.n}
            </b>
            <small>
              {m.date} · {m.win ? "Won" : "Lost"}
              {m.plant ? " · planted " + m.plant : ""}
              {m.same_series ? " · same series" : ""}
            </small>
          </div>
          <p>
            <b>Same</b> · {m.same.join(" · ") || "No single strong match"}
            {!!m.apart.length && (
              <>
                <br />
                <b>Different</b> · {m.apart.join(" · ")}
              </>
            )}
          </p>
          <span title="Weighted overlap, not a probability">
            {Math.round(m.score * 100)}/100 alike
          </span>
          <button
            className="btn"
            onClick={() =>
              show({
                name: "Side by side · " + m.name + " R" + m.n,
                ids: [rid, m.rid],
                pair: m.rid,
                detail: "The round you chose is on the left.",
              })
            }
          >
            Compare <ArrowUpRight size={14} />
          </button>
        </article>
      ))}
      {ready?.data && (
        <small>
          {ready.data.pool.toLocaleString("en-US")} rounds searched on the same
          map and side, from any date.
          {ready.data.missing.length
            ? " Missing · " + ready.data.missing.join(", ")
            : ""}
        </small>
      )}
    </details>
  );
}

type Reply = {
  topic: string;
  observation: string;
  interpretation: string;
  recommendation: string;
  uncertainty: string;
  scope: string;
  mode: string;
  view: string;
  evidence: {
    label: string;
    hits: number;
    total: number;
    refs: string[];
    events: string[];
  }[];
};
const prompts = [
  "Where do they set up utility?",
  "Who holds the Operator?",
  "What changed recently?",
  "Show exceptions",
  "What should we practice?",
  "How do they play pistol rounds?",
];

export function Analyst({
  scope,
  self,
  keep,
  show,
}: {
  scope: Scope;
  self: boolean;
  keep: (text: string) => void;
  show: Show;
}) {
  const [q, edit] = useState("");
  const [state, set] = useState<{
    asked?: string;
    reply?: Reply;
    error?: string;
  }>({});
  async function ask(question: string) {
    edit(question);
    set({ asked: question });
    try {
      const reply = await request<Reply>("/preparation/ask", "POST", {
        scope,
        question,
        own: self,
      });
      set((s) => (s.asked === question ? { asked: question, reply } : s));
    } catch (e) {
      set((s) =>
        s.asked === question ? { asked: question, error: String(e) } : s,
      );
    }
  }
  const r = state.reply;
  return (
    <details className="panel askPanel">
      <summary>Ask about this preparation</summary>
      <div className="stack">
        <form
          className="flex"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) void ask(q.trim());
          }}
        >
          <input
            aria-label="Preparation question"
            placeholder="For example, where does their Killjoy set up?"
            maxLength={500}
            value={q}
            onChange={(e) => edit(e.target.value)}
          />
          <button className="primary" disabled={!q.trim()}>
            Ask
          </button>
        </form>
        <div className="flex">
          {prompts.map((t) => (
            <button className="btn" key={t} onClick={() => void ask(t)}>
              {t}
            </button>
          ))}
        </div>
        <div role="status" className="stack">
          {state.asked && !r && !state.error && <p>Checking the rounds…</p>}
          {state.error && <p>{state.error}</p>}
          {r && (
            <>
              <dl className="reply">
                <dt>Observation</dt>
                <dd>{r.observation}</dd>
                {!!r.evidence.length && (
                  <>
                    <dt>Evidence</dt>
                    <dd className="flex">
                      {r.evidence.map((e) => (
                        <button
                          key={e.label}
                          className="btn"
                          disabled={!e.refs.length}
                          onClick={() =>
                            show({
                              name: e.label + " · " + e.hits + "/" + e.total,
                              ids: e.refs,
                              events: e.events,
                              detail: r.observation,
                            })
                          }
                        >
                          {e.label} {e.hits}/{e.total}
                        </button>
                      ))}
                    </dd>
                  </>
                )}
                {r.interpretation && (
                  <>
                    <dt>Interpretation</dt>
                    <dd>{r.interpretation}</dd>
                  </>
                )}
                <dt>Recommendation</dt>
                <dd>{r.recommendation}</dd>
                <dt>Uncertainty</dt>
                <dd>{r.uncertainty}</dd>
              </dl>
              <div className="flex">
                {!!r.evidence.length && (
                  <button
                    className="btn"
                    onClick={() => keep(r.observation + " " + r.recommendation)}
                  >
                    Append to coach notes
                  </button>
                )}
                {["operator-setup", "situations", "compositions"].includes(
                  r.view,
                ) && (
                  <button
                    className="link"
                    onClick={() =>
                      document
                        .getElementById(r.view)
                        ?.scrollIntoView({ block: "start" })
                    }
                  >
                    Go to this panel
                  </button>
                )}
              </div>
              <small>
                {r.mode} · {r.scope}. Nothing is sent to an AI service.
              </small>
            </>
          )}
        </div>
      </div>
    </details>
  );
}

export type { Scouted };
