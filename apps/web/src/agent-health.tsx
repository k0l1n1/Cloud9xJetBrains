import { useState, useEffect } from "react";
import {
  agent,
  registry,
  verified,
  version,
  skillName,
  ability,
} from "./agents";
import { Agent, Skill, Icon } from "./agent-ui";
import { useData, percent, type Workspace } from "./lib";
type Row = {
  agent: string;
  games: number;
  rounds: number;
  appearances: number;
  abilities: {
    target: string;
    casts: number;
    origins: number;
    slots: string[];
    mapped: boolean;
  }[];
};
export function AgentHealth({ w }: { w: Workspace }) {
  const [retry, set] = useState(0);
  const { data, error } = useData<Row[]>("/data/agents", retry);
  const [failed, mark] = useState<Set<string>>();
  useEffect(() => {
    let live = true;
    const urls = new Set(
      registry.flatMap((a) => [
        a.portrait,
        a.roleIcon,
        ...a.abilities.map((s) => s.icon),
      ]),
    );
    const broken = new Set<string>();
    const queue = Array.from(urls);
    async function check() {
      while (live && queue.length) {
        const url = queue.pop();
        if (!url) continue;
        const img = new Image();
        img.src = url + "?v=" + version;
        try {
          await img.decode();
        } catch {
          broken.add(url);
        }
      }
    }
    void Promise.all(Array.from({ length: 6 }, check)).then(() => {
      if (live) mark(broken);
    });
    return () => {
      live = false;
    };
  }, [retry]);
  const teams = new Map<string, string>();
  for (const g of w.c.games)
    for (const p of g.roster)
      if (!teams.has(p.agent) || p.team === w.f.team)
        teams.set(p.agent, p.team);
  const rows = (data ?? []).map((r) => {
    const a = agent(r.agent);
    const missing =
      a?.abilities.filter((s) => !s.icon || failed?.has(s.icon)) ?? [];
    const unknown = r.abilities.filter(
      (s) => !s.mapped || !ability(s.target, r.agent),
    );
    const casts = r.abilities.reduce((n, v) => n + v.casts, 0),
      origins = r.abilities.reduce((n, v) => n + v.origins, 0);
    const status = !a
      ? "Unknown identity"
      : !failed
        ? "Checking"
        : failed.has(a.portrait)
          ? "Missing portrait"
          : unknown.length || failed.has(a.roleIcon)
            ? "Needs review"
            : missing.length
              ? "Missing ability icons"
              : !casts || origins < casts
                ? "Limited"
                : "Ready";
    return { a, r, missing, unknown, casts, origins, status };
  });
  const absent = registry.filter((a) => !rows.some((x) => x.a === a));
  return (
    <section className="panel pad stack">
      <div className="flex">
        <h2>Agent health</h2>
        <button
          className="btn push"
          onClick={() => {
            mark(undefined);
            set(retry + 1);
          }}
        >
          Retry agent assets
        </button>
      </div>
      {error ? (
        <p role="alert">
          Agent diagnostics unavailable. Check the API and retry.
        </p>
      ) : !data || !failed ? (
        <p role="status">Checking agents…</p>
      ) : (
        <>
          <p>
            {rows.length} detected ·{" "}
            {rows.filter((x) => x.status === "Ready").length} ready ·{" "}
            {rows.filter((x) => x.a && x.status !== "Ready").length} partial ·{" "}
            {rows.filter((x) => !x.a).length} unknown ·{" "}
            {registry.filter((a) => failed.has(a.portrait)).length} missing
            portraits · {rows.reduce((n, x) => n + x.unknown.length, 0)}{" "}
            unmapped abilities
          </p>
          <p>
            Coverage counts casts with finite origins. Limited includes
            incomplete origins. Reference {version} · verified {verified}.
            Historical slots may vary.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table className="agentHealth">
              <thead>
                <tr>
                  {[
                    "Agent",
                    "Role",
                    "Games",
                    "Portrait",
                    "Abilities",
                    "Coverage",
                    "Status",
                  ].map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ r, a, status, missing, casts, origins }) => {
                  const team = teams.get(r.agent);
                  return (
                    <tr key={r.agent}>
                      <td data-label="Agent">
                        <details>
                          <summary>
                            {status !== "Missing portrait" && (
                              <Agent name={r.agent} />
                            )}{" "}
                            {a?.name ?? r.agent}
                          </summary>
                          <p>
                            GRID {r.agent} · {r.appearances} roster appearances
                            · {r.rounds} distinct rounds · {origins}/{casts}{" "}
                            located
                          </p>
                          {team && (
                            <a
                              className="link"
                              href={
                                "/utility?" +
                                new URLSearchParams({
                                  team,
                                  agent: r.agent,
                                })
                              }
                            >
                              Open utility analysis
                            </a>
                          )}
                          {r.abilities.map((s) => (
                            <p key={s.target}>
                              <Skill target={s.target} owner={r.agent} />{" "}
                              {skillName(s.target, r.agent)} · {s.casts} casts ·{" "}
                              {s.origins} located ·{" "}
                              {s.slots.join(" / ") || "Unknown slot"}
                              {!s.mapped ? " · Unmapped" : ""}
                            </p>
                          ))}
                          {missing.length > 0 && (
                            <p>
                              Missing icons ·{" "}
                              {missing.map((v) => v.name).join(", ")}
                            </p>
                          )}
                        </details>
                      </td>
                      <td data-label="Role">
                        {a && (
                          <Icon url={a.roleIcon} label={a.role} size={16} />
                        )}{" "}
                        {a?.role ?? "—"}
                      </td>
                      <td data-label="Games">{r.games}</td>
                      <td data-label="Portrait">
                        {!a
                          ? "—"
                          : failed.has(a.portrait)
                            ? "Missing"
                            : "Ready"}
                      </td>
                      <td data-label="Abilities">{r.abilities.length} observed</td>
                      <td data-label="Coverage">{percent(origins, casts)}</td>
                      <td data-label="Status">{status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {absent.length > 0 && (
            <p>Catalog only · {absent.map((a) => a.name).join(", ")}</p>
          )}
        </>
      )}
    </section>
  );
}
