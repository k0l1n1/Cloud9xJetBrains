import { useState } from "react";
import { Agent, Skill } from "./agent-ui";
import { agentName, skillName } from "./agents";
import { distinct, percent, title, type Workspace, type Analysis } from "./lib";

export function Combinations({ w }: { w: Workspace }) {
  const [page, turn] = useState(0);
  const [search, set] = useState("");
  const all = (w.a.chains ?? []).filter((c) => c.area === w.map);
  const rows = all.filter((c) =>
    [
      c.side,
      agentName(c.lead_agent),
      agentName(c.follow_agent),
      skillName(c.lead, c.lead_agent),
      skillName(c.follow, c.follow_agent),
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <details className="panel pad">
      <summary>
        Teammate utility · {title(w.map)} · {all.length} repeated pairs
      </summary>
      <p>
        Within five seconds, in the same round and on the same side of freeze
        end. Player, agent and ability select the first cast. Time filters apply
        to both. A sequence alone cannot establish coordination or effect.
      </p>
      <label>
        Find a combination{" "}
        <input
          placeholder="Agent, ability or side"
          value={search}
          onChange={(e) => {
            turn(0);
            set(e.target.value);
          }}
        />
      </label>
      <p>
        Share of rounds containing the first cast. Each pair needs two
        supporting rounds. Other rounds had no matching follow-up in this
        window.
      </p>
      {!rows.length && (
        <p>
          No repeated pair matches. Try a wider time range or clear the search.
        </p>
      )}
      {rows.length > 12 && (
        <div className="flex">
          <button
            className="btn"
            disabled={!page}
            onClick={() => turn(page - 1)}
          >
            Previous pairs
          </button>
          <small>
            {page * 12 + 1}–{Math.min(rows.length, page * 12 + 12)} of{" "}
            {rows.length} · by round count
          </small>
          <button
            className="btn"
            disabled={(page + 1) * 12 >= rows.length}
            onClick={() => turn(page + 1)}
          >
            Next pairs
          </button>
        </div>
      )}
      <div key={page + search} className="scroll" style={{ maxHeight: 390 }}>
        {rows.slice(page * 12, page * 12 + 12).map((c) => {
          const ids = new Set(c.refs);
          const pool = w.a.lead_rounds?.[c.pool] ?? c.refs;
          const others = pool.filter((id) => !ids.has(id));
          const total = pool.length;
          const label =
            skillName(c.lead, c.lead_agent) +
            " → " +
            skillName(c.follow, c.follow_agent);
          return (
            <article
              key={JSON.stringify([
                c.side,
                c.lead_agent,
                c.lead,
                c.follow_agent,
                c.follow,
              ])}
              className="stack pad"
            >
              <div className="flex">
                <Agent name={c.lead_agent} />
                <Skill target={c.lead} owner={c.lead_agent} />
                <b>{skillName(c.lead, c.lead_agent)}</b>→
                <Agent name={c.follow_agent} />
                <Skill target={c.follow} owner={c.follow_agent} />
                <b>{skillName(c.follow, c.follow_agent)}</b>
              </div>
              <small>
                {title(c.side)} · {c.series} supporting series · median gap{" "}
                {Number(c.delay.toFixed(3))}s{" "}
                {c.series < 3 ? "· Limited sample" : ""}
              </small>
              <div className="flex">
                <button
                  className="btn"
                  onClick={() => w.evidence(label, c.refs)}
                >
                  {c.refs.length}/{total} rounds ·{" "}
                  {percent(c.refs.length, total)} ↗
                </button>
                {!!others.length && (
                  <button
                    className="link"
                    onClick={() =>
                      w.evidence(label + " · No observed follow-up", others)
                    }
                  >
                    Other rounds ({others.length})
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </details>
  );
}
export function changes(rounds: Analysis["rounds"]) {
  const index = new Map(rounds.map((r) => [JSON.stringify([r.gid, r.n]), r]));
  return rounds.flatMap((r) => {
    const before = index.get(JSON.stringify([r.gid, r.n - 1]));
    if (
      !before ||
      before.side !== r.side ||
      before.owners?.length !== 1 ||
      r.owners?.length !== 1
    )
      return [];
    return [{ before, after: r, from: before.owners[0], to: r.owners[0] }];
  });
}
export const bands = ["buy", "0–20s", "20–40s", "40–60s", "60s+"];
export function killBand(sec: number) {
  return bands[sec < 0 ? 0 : 1 + Math.min(3, Math.floor(sec / 20))];
}
export function WeaponReview({
  w,
  band,
  set,
  side,
  choose,
}: {
  w: Workspace;
  band: string;
  set: (v: string) => void;
  side: string;
  choose: (v: string) => void;
}) {
  const rows = (w.a.windows ?? []).filter(
    (v) =>
      v.area === w.map &&
      (!side || v.side === side) &&
      (!band || v.band === band),
  );
  const ids = new Set(w.games.filter((g) => g.map === w.map).map((g) => g.gid));
  const pairs = changes(
    w.a.rounds.filter((r) => ids.has(r.gid) && (!side || r.side === side)),
  );
  const switched = pairs.filter((p) => p.from !== p.to);
  const full = !w.f.agent && !w.f.player;
  const weapon = title(w.f.weapon);
  return (
    <details className="panel pad">
      <summary>
        {weapon} profile · {title(w.map)} · timing and holder changes{" "}
        {side && " · " + title(side)} {band && " · " + band}
      </summary>
      <div className="flex pad">
        <select
          aria-label="Profile side"
          value={side}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Both sides</option>
          <option value="defender">Defense</option>
          <option value="attacker">Attack</option>
        </select>
        <select
          aria-label="Kill window"
          value={band}
          onChange={(e) => {
            set(e.target.value);
          }}
        >
          <option value="">All kill times</option>
          {bands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </div>
      <p>
        Opening kills are the first recorded kill of the round. Repeated shooter
        locations use the most frequent 5 m cell by distinct round. A kill
        location cannot establish a held angle.
      </p>
      {!rows.length && <p>No matching weapon kills.</p>}
      <div className="scroll" style={{ maxHeight: 300 }}>
        {rows.map((v) => (
          <article
            key={JSON.stringify([v.player, v.agent, v.side, v.band])}
            className="stack pad"
          >
            <div className="flex">
              <Agent name={v.agent} />
              <b>
                {w.names[v.player] || v.player} · {agentName(v.agent)}
              </b>{" "}
              {title(v.side)} · {v.band}
              <button
                className="btn"
                onClick={() => w.evidence(weapon + " · " + v.band, v.refs)}
              >
                {v.kills} kills in {v.refs.length} rounds ↗
              </button>
            </div>
            <small>
              {v.openings} opening kills · {v.located}/{v.kills} located
            </small>
            {v.region && (
              <button
                className="link"
                onClick={() =>
                  w.evidence(weapon + " · " + v.region, v.region_refs)
                }
              >
                Repeated cell · {v.region} · {v.region_refs.length} rounds ↗
              </button>
            )}
          </article>
        ))}
      </div>
      <h3>Freeze-end holder changes</h3>
      <p>
        Same game and side, consecutive rounds with one known holder in each.
        Kill timing does not filter inventories. Changes cannot prove transfers.
      </p>
      {!full ? (
        <p>Clear player and agent filters for the full team.</p>
      ) : !pairs.length ? (
        <p>No comparable adjacent rounds.</p>
      ) : (
        <>
          <b>
            {switched.length}/{pairs.length} changed ·{" "}
            {percent(switched.length, pairs.length)}
          </b>
          <div className="scroll" style={{ maxHeight: 210 }}>
            {switched.map(({ before, after, from, to }) => (
              <button
                className="row"
                key={after.rid}
                onClick={() =>
                  w.evidence(weapon + " · holder change", [
                    before.rid,
                    after.rid,
                  ])
                }
              >
                {title(after.side)} · R{before.n} → R{after.n} ·{" "}
                {w.names[from] || from} → {w.names[to] || to} ↗
              </button>
            ))}
          </div>
          <button
            className="link"
            onClick={() =>
              w.evidence(
                "Comparable inventories",
                distinct(pairs.flatMap((p) => [p.before.rid, p.after.rid])),
              )
            }
          >
            Review eligible rounds
          </button>
        </>
      )}
    </details>
  );
}
