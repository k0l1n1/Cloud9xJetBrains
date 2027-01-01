import { useState } from "react";
import {
  agent,
  agentName,
  ability,
  skillName,
  compositions,
  version,
} from "./agents";
import { distinct, percent, title, type Workspace } from "./lib";
export function Icon({
  url,
  label,
  size = 24,
  eager = false,
}: {
  url?: string | null;
  label: string;
  size?: number;
  eager?: boolean;
}) {
  const [bad, fail] = useState("");
  return url && bad !== url ? (
    <img
      className="agentIcon"
      alt={label}
      title={label}
      width={size}
      height={size}
      loading={eager ? "eager" : "lazy"}
      src={url + "?v=" + version}
      onError={() => fail(url)}
    />
  ) : (
    <span
      role="img"
      className="initial"
      aria-label={label + " · image unavailable"}
      title={label + " · image unavailable"}
    >
      {label.slice(0, 2)}
    </span>
  );
}
export function Agent({
  name,
  eager = false,
  size = 31,
}: {
  name: string;
  eager?: boolean;
  size?: number;
}) {
  const a = agent(name);
  return (
    <Icon
      size={size}
      eager={eager}
      url={a?.portrait}
      label={a ? a.name + " · " + a.role : name + " · unknown agent"}
    />
  );
}
export function Skill({
  target,
  owner,
  eager = false,
}: {
  target: string;
  owner?: string;
  eager?: boolean;
}) {
  const ab = ability(target, owner);
  return ab?.icon ? (
    <Icon
      label={skillName(target, owner) + (ab.legacy ? " · historical" : "")}
      url={ab.icon}
      eager={eager}
      size={21}
    />
  ) : null;
}
export async function printReady(selector: string) {
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
  const images = Array.from(
    document.querySelectorAll<HTMLImageElement>(selector + " img"),
  );
  await Promise.allSettled(
    images.map((i) => {
      i.loading = "eager";
      return i.decode();
    }),
  );
  requestAnimationFrame(() => window.print());
}
export function Compositions({ w }: { w: Workspace }) {
  const groups = compositions(w.games, w.f.team);
  const total = groups.reduce((n, g) => n + g.games.length, 0);
  const [role, filter] = useState("");
  if (!total) return <p>No complete team compositions in this selection.</p>;
  const roles = distinct(
    groups.flatMap((g) => g.names.map((n) => agent(n)?.role ?? "Unknown")),
  );
  return (
    <details className="panel pad">
      <summary>Team compositions · {total} complete maps</summary>
      <p>
        Sorted by frequency in this selection. Player names are from the latest
        appearance of each lineup. Wins cover maps with a recorded winner. Small
        samples can be misleading.
      </p>
      <label>
        Show role{" "}
        <select
          aria-label="Composition role"
          value={role}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All agents</option>
          {roles.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <div className="scroll">
        {groups.map(({ names, games }) => {
          const decided = games.filter((g) => g.winner in g.teams);
          const wins = decided.filter((g) => g.winner === w.f.team).length;
          const gids = new Set(games.map((g) => g.gid));
          return (
            <div
              key={JSON.stringify(names)}
              className="row"
              style={{ flexWrap: "wrap" }}
            >
              {names
                .filter((n) => !role || (agent(n)?.role ?? "Unknown") === role)
                .map((n) => {
                  const a = agent(n);
                  const recent = games[0].roster.find(
                    (p) => p.team === w.f.team && agentName(p.agent) === n,
                  )!;
                  return (
                    <a
                      key={n}
                      className="flex"
                      href={
                        "/utility?" +
                        new URLSearchParams({
                          team: w.f.team,
                          agent: recent.agent,
                          ...(w.f.map ? { map: w.f.map } : {}),
                        })
                      }
                      title={"Explore " + n + " utility"}
                    >
                      <Agent name={n} />
                      <small>
                        {n}
                        <br />
                        {a?.role ?? "Unknown"} · {recent.name}
                      </small>
                    </a>
                  );
                })}
              <button
                className="link push"
                onClick={() =>
                  w.evidence(
                    names.join(" / "),
                    w.a.rounds.filter((r) => gids.has(r.gid)).map((r) => r.rid),
                  )
                }
              >
                {games.length}/{total} picks · {percent(games.length, total)} ·{" "}
                {wins}/{decided.length} won · {percent(wins, decided.length)}
              </button>
              <small>
                {distinct(games.map((g) => title(g.map))).join(", ")} · Latest{" "}
                {games[0].date}
                {games.length < 5 ? " · Limited sample" : ""}
              </small>
            </div>
          );
        })}
      </div>
    </details>
  );
}
