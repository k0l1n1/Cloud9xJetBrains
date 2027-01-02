import { useState } from "react";
import type { Game } from "./lib";
import { reference } from "./coords";
import { agent } from "./agents";
export function touring() {
  return (
    typeof window !== "undefined" &&
    (new URLSearchParams(location.search).get("tour") === "1" ||
      window.name === "stratos-temporary-tour")
  );
}
export function workspaceStorage() {
  return touring() ? sessionStorage : localStorage;
}
export function demoUrl(games: Game[]) {
  const counts = new Map<string, Set<string>>();
  const key = (map: string, team: string) => map + "|" + team;
  for (const g of games)
    for (const team of Object.keys(g.teams)) {
      const k = key(g.map, team);
      const ids = counts.get(k) ?? new Set<string>();
      ids.add(g.sid);
      counts.set(k, ids);
    }
  let url = "",
    best = -1;
  for (const g of games) {
    const teams = Object.keys(g.teams);
    if (
      teams.length !== 2 ||
      !reference(g.map) ||
      g.roster.some((p) => !agent(p.agent))
    )
      continue;
    const depth = Math.min(
      ...teams.map((t) => counts.get(key(g.map, t))!.size),
    );
    const team = teams.find((t) => g.teams[t] === "Cloud9") ?? teams[0],
      opponent = teams.find((t) => t !== team)!;
    const score =
      Math.min(depth, 10) +
      (depth >= 5 && g.teams[team] === "Cloud9" ? 20 : 0) +
      (depth >= 5 && g.teams[opponent] === "Sentinels" ? 5 : 0) +
      (g.map === "lotus" ? 1 : 0);
    if (score <= best) continue;
    best = score;
    url =
      "/match-preparation?" +
      new URLSearchParams({ team, opponent, map: g.map, tour: "1" });
  }
  return url;
}
const steps = [
  "Start with a scouting question. Which opening should we rehearse?",
  "Check the suggested teams, map and sample. Adjust them if needed.",
  "Generate Match Preparation to analyze both histories.",
  "Read the game plan. Each card compares this team with other teams on the same agent.",
  "Open Rounds lost on a card. These rounds show the habit, not proof of why they lost.",
  "Open Past match check. It scouts this team again from earlier days, then opens the real match.",
  "Open Map and rounds, then Review evidence to see the round and event identifiers.",
  "Play the evidence timeline. Close the evidence drawer when finished.",
  "Add a practice item. In Tactical studio use Draw to plan a hypothetical response and rehearse it.",
  "Open Practice planner, assign roles and choose a session length.",
  "Return to Match preparation and use Full PDF. Review before sharing.",
];
export function Tour() {
  const [index, set] = useState(0);
  return (
    <section className="panel pad" aria-label="Guided demo">
      <div className="flex">
        <b>
          Guided demo · {index + 1}/{steps.length}
        </b>
        <progress value={index + 1} max={steps.length} />
        <button
          className="btn"
          disabled={!index}
          onClick={() => set(index - 1)}
        >
          Previous step
        </button>
        <button
          className="btn"
          disabled={index === steps.length - 1}
          onClick={() => set(index + 1)}
        >
          Next step
        </button>
        <button className="link" onClick={() => set(0)}>
          Restart guide
        </button>
        <button className="link" onClick={() => set(steps.length - 1)}>
          Skip to export
        </button>
        <button className="link" onClick={() => window.close()}>
          Exit demo
        </button>
      </div>
      <p style={{ margin: "6px 0" }} aria-live="polite">
        {steps[index]}
      </p>
      <small>
        Temporary workspace · Server edits disabled. Close this tab to return to
        your original workspace.
      </small>
    </section>
  );
}
