"use client";
import { agent, agentName, options } from "./agents";
import { Agent, Compositions } from "./agent-ui";

import { useState, useEffect, useMemo } from "react";
import { touring, Tour, workspaceStorage, demoUrl } from "./tour";
import { usePathname } from "next/navigation";
import { Board } from "./board";
import dynamic from "next/dynamic";
import { InspectRounds } from "./inspect";
const Prep = dynamic(() => import("./prep"), {
  loading: () => <div role="status">Loading preparation tools…</div>,
});
import {
  ClipboardList,
  Radar,
  Fingerprint,
  TrendingUp,
  Swords,
  ListChecks,
  Bookmark,
  LayoutDashboard,
  ScanSearch,
  Waypoints,
  Crosshair,
  Map as MapIcon,
  Clapperboard,
  ChartNoAxesCombined,
  Columns2,
  ShieldCheck,
  Sparkles,
  FileText,
  Settings,
  PanelLeft,
  ChevronRight,
  SlidersHorizontal,
  Users,
  Shield,
  CalendarDays,
  Database,
  Plus,
  Layers3,
  Search,
  BookMarked,
  RotateCcw,
  Menu,
  type LucideIcon,
} from "lucide-react";
import {
  initial,
  query,
  useData,
  type Workspace,
  type S,
  type Filter,
  distinct,
  opponent,
} from "./lib";
import { Modal, Select, Empty, RoundList, Summary } from "./shared";
import {
  Overview,
  Utility,
  Matches,
  Insights,
  Roster,
  Metrics,
  mapData,
} from "./dashboard";
import { Weapons, Compare, Patterns } from "./intel";
import { Dataset } from "./dataset";
import { Review } from "./review";
import { Reports, Assistant } from "./writing";

const nav: [string, string, LucideIcon, string][] = [
  ["dashboard", "Dashboard", LayoutDashboard, "Team overview"],
  [
    "match-preparation",
    "Match preparation",
    ClipboardList,
    "Match preparation",
  ],
  ["scouting", "Scouting", ScanSearch, "Opponent scouting"],
  ["tactical-map", "Tactical map", MapIcon, "Tactical map"],
  ["replay", "Match replay", Clapperboard, "Historical match replay"],
  ["utility", "Utility", Waypoints, "Utility intelligence"],
  ["operator", "Operator", Crosshair, "Weapon profile"],
  ["patterns", "Patterns", ChartNoAxesCombined, "Tactical patterns"],
  ["compare", "Compare", Columns2, "Compare"],
  ["self-scouting", "Self-scouting", ShieldCheck, "Self-scouting"],
  ["assistant", "Analyst", Sparkles, "STRATOS Analyst"],
  ["reports", "Reports", FileText, "Scouting reports"],
  ["tactical-dna", "Tactical DNA", Radar, "Tactical DNA"],
  ["predictability", "Predictability", Fingerprint, "Predictability"],
  ["counter-strategy", "Counter-strategy", Swords, "Counter-strategy"],
  ["evolution", "Strategy evolution", TrendingUp, "Strategy evolution"],
  ["practice-planner", "Practice planner", ListChecks, "Practice planner"],
  ["bookmarks", "Bookmarks", Bookmark, "Bookmarks"],
  ["data-status", "Data status", Database, "Data status"],
  ["settings", "Settings", Settings, "Settings"],
];
const groups: Record<string, string[]> = {
  Prepare: [
    "dashboard",
    "match-preparation",
    "scouting",
    "utility",
    "operator",
    "replay",
    "self-scouting",
    "practice-planner",
    "reports",
  ],
  "More tools": [
    "tactical-map",
    "patterns",
    "compare",
    "assistant",
    "tactical-dna",
    "predictability",
    "counter-strategy",
    "evolution",
    "bookmarks",
  ],
  System: ["data-status", "settings"],
};
function Logo() {
  return (
    <div className="brand">
      <svg width="34" height="33" viewBox="0 0 40 34" aria-hidden>
        <path fill="#f5f5f5" d="M1 24 16 1h22l-5 7H20L10 24Z" />
        <path fill="#a1a1aa" d="M14 23 22 11h9l-8 12Z" />
        <path fill="#dddde1" d="M39 10 24 33H2l5-7h13l10-16Z" />
      </svg>
      <b>STRATOS</b>
    </div>
  );
}
function waitUI(error: string | undefined, retry: () => void) {
  return error ? (
    <div className="empty" role="alert">
      {error}
      <button onClick={retry}>Retry</button>
    </div>
  ) : (
    <div className="loading" role="status" aria-label="Loading analytics">
      <div />
      <div />
      <div />
    </div>
  );
}
function keyMap(pairs: string[][]): Record<string, string> {
  return Object.fromEntries(pairs.sort((a, b) => a[1].localeCompare(b[1])));
}
export default function Console() {
  const [path, profileId] = usePathname().slice(1).split("/");
  const [fold, foldGroup] = useState<string[]>(
    groups["More tools"].includes(path) ? [] : ["More tools"],
  );
  const [analyst, mode] = useState(false);
  function remember(key: string, v: boolean) {
    try {
      workspaceStorage().setItem(key, String(v));
    } catch {}
  }

  const special = [
    "match-preparation",
    "self-scouting",
    "tactical-dna",
    "predictability",
    "counter-strategy",
    "evolution",
    "practice-planner",
    "bookmarks",
    "data-status",
  ].includes(path);
  const [section, label, , heading] = nav.find((r) => r[0] === path) || nav[0];
  const [rev, retry] = useState(0),
    [collapsed, collapse] = useState(false),
    [open, setOpen] = useState(false);
  const [role, setRole] = useState("");
  const [more, setMore] = useState(false),
    [bookmarks, showBookmarks] = useState(false),
    [search, setSearch] = useState(false),
    [text, setText] = useState(""),
    [saved, save] = useState(false);
  const [proof, setProof] = useState<{
      heading: string;
      refs: string[];
      scope?: Filter;
    }>(),
    [rid, select] = useState(""),
    [focused, focus] = useState(""),
    [custom, set] = useState<Filter>();
  const { data: c, error } = useData<S["Catalog"]>("/catalog", rev);
  const info = useData<{ sample?: boolean }>("/ready", rev);
  const notes = useData<Record<string, S["Note"]>>(
    bookmarks ? "/notes" : "",
    rev,
  );
  const teams = useMemo(
    () =>
      Object.fromEntries(
        [...(c?.games || [])].reverse().flatMap((g) => Object.entries(g.teams)),
      ),
    [c],
  );
  const def =
    Object.keys(teams).find((id) => teams[id] === "Cloud9") ||
    Object.keys(teams)[0];
  const f = custom || initial(def);
  const [restored, restore] = useState(false);
  useEffect(() => {
    function load() {
      const params = new URLSearchParams(location.search);
      const team = params.get("team");
      if (team) {
        const value: Record<string, string | number> = { team };
        for (const k of [
          "map",
          "side",
          "opponent",
          "tournament",
          "player",
          "agent",
          "ability",
          "weapon",
          "patch",
          "since",
          "until",
          "phase",
          "number",
          "start",
          "stop",
          "radius",
          "trade",
        ]) {
          const v = params.get(k);
          if (v)
            value[k] = ["number", "start", "stop", "radius", "trade"].includes(
              k,
            )
              ? Number(v)
              : v;
        }
        set({ ...initial(team), ...value });
      } else set(undefined);
      select(params.get("round") || "");
      restore(true);
    }
    load();
    try {
      collapse(
        workspaceStorage().getItem("slim") === "true" && innerWidth > 1000,
      );
      const on = workspaceStorage().getItem("analyst") === "true";
      mode(on);
      if (on) foldGroup([]);
    } catch {}
    window.addEventListener("popstate", load);
    return () => window.removeEventListener("popstate", load);
  }, []);
  useEffect(() => {
    if (restored && f.team) {
      const params = new URLSearchParams(query(f).split("?")[1]);
      if (touring()) {
        window.name = "stratos-temporary-tour";
        params.set("tour", "1");
      }
      const draft = new URLSearchParams(location.search).get("prep");
      if (draft && (special || section === "replay")) params.set("prep", draft);
      if (rid && section === "replay") params.set("round", rid);
      if (location.search !== "?" + params.toString())
        window.history.replaceState(null, "", location.pathname + "?" + params);
    }
  }, [f, rid, section, restored, special]);
  const { data: a, error: issue } = useData<S["Analysis"]>(
    c && f.team ? query(f) : "",
    rev,
  );
  const team = teams[f.team],
    all = (c?.games || []).filter((g) => f.team in g.teams);
  const names = useMemo(
    () =>
      Object.fromEntries(
        [...(c?.games || [])]
          .reverse()
          .flatMap((g) => g.roster.map((p) => [p.pid, p.name])),
      ),
    [c],
  );
  const opponents = keyMap(
    all.map((g) => [opponent(g, f.team), g.teams[opponent(g, f.team)]]),
  );
  const candidates = all.filter((g) => !f.opponent || f.opponent in g.teams);
  const agents = candidates.flatMap((g) =>
    g.roster.filter((p) => p.team === f.team),
  );
  const matching = new Set(a?.rounds.map((r) => r.gid)),
    games = all.filter((g) => matching.has(g.gid));
  const go = (s: string) => {
    window.history.pushState(null, "", "/" + s + location.search);
    if (groups["More tools"].includes(s))
      foldGroup((old) => old.filter((x) => x !== "More tools"));
    setOpen(false);
    setSearch(false);
    showBookmarks(false);
    setProof(undefined);
    window.scrollTo(0, 0);
  };
  const update = (patch: Partial<Filter>) => {
    select("");
    save(false);
    set({ ...f, ...patch });
  };
  const play = (id: string, scope?: Filter) => {
    const selectedGame = c?.games.find((g) => id.startsWith(g.gid + "."));
    if (scope) set(scope);
    else if (selectedGame && !a?.rounds.some((r) => r.rid === id))
      set(
        initial(
          f.team in selectedGame.teams
            ? f.team
            : Object.keys(selectedGame.teams)[0],
        ),
      );
    select(id);
    go("replay");
  };
  const evidence = (heading: string, refs: string[], scope?: Filter) =>
    setProof({ heading, refs, scope });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const w: Workspace | undefined =
    c && a
      ? {
          c,
          analyst,
          a,
          f,
          update,
          go,
          evidence,
          play,
          games,
          names,
          team,
          focus,
          map:
            games.find((g) => g.map === focused)?.map ||
            mapData({ games, f })[0]?.name,
        }
      : undefined;
  const pattern = proof && a?.patterns.find((p) => p.refs === proof.refs);
  const selected = new Set(pattern?.event_ids);
  const match =
    pattern && games.find((g) => g.gid === pattern.refs[0].split(".")[0]);
  const extra = [
    f.player && names[f.player],
    f.agent,
    f.since,
    f.until,
    f.tournament,
    f.patch,
    f.phase,
    f.ability,
    f.start != null ? "From " + f.start + "s" : null,
    f.stop != null ? "Until " + f.stop + "s" : null,
  ].filter(Boolean);
  function body(w: Workspace) {
    if (special)
      return (
        <>
          <Prep w={w} section={section} profileId={profileId} />
          {section === "self-scouting" && w.games.length > 0 && (
            <details>
              <summary>Original self-scouting patterns</summary>
              <Patterns w={w} self />
            </details>
          )}
        </>
      );
    if (section === "reports")
      return (
        <>
          <button className="btn" onClick={() => go("match-preparation")}>
            Open saved preparations
          </button>
          <Reports w={w} />
        </>
      );
    if (section === "settings")
      return (
        <div className="stack">
          <Dataset />
          <section className="panel">
            <header>
              <h2>Local workspace</h2>
            </header>
            <div className="pad stack">
              <b>Data coverage</b>
              <p>
                {w.c.coverage.series} series · {w.c.coverage.games} maps ·{" "}
                {w.c.coverage.rounds} rounds · {w.c.coverage.excluded} excluded
                game IDs
              </p>
              <p>
                {Object.entries(w.c.coverage.quality)
                  .map(([q, n]) => q + " " + n)
                  .join(" · ")}
              </p>
              <p>
                Only quality “ok” casts are plotted. VCT Americas 2025 has 1 Hz
                samples. Positions are interpolated, with no landing
                information.
              </p>
              <div className="flex">
                <button
                  className="primary"
                  onClick={() => {
                    try {
                      workspaceStorage().setItem("filters", JSON.stringify(f));
                      save(true);
                    } catch {
                      setProof({
                        heading: "Browser storage unavailable",
                        refs: [],
                      });
                    }
                  }}
                >
                  {saved ? "Saved" : "Save current filters"}
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    try {
                      const v = JSON.parse(
                        workspaceStorage().getItem("filters") || "null",
                      );
                      if (!v || !Object.hasOwn(teams, v.team)) throw Error();
                      set({ ...initial(v.team), ...v });
                      select("");
                      focus("");
                      go("dashboard");
                    } catch {
                      setProof({
                        heading: "No usable saved filters",
                        refs: [],
                      });
                    }
                  }}
                >
                  Restore filters
                </button>
                <button className="btn" onClick={() => retry(rev + 1)}>
                  Refresh imports
                </button>
              </div>
              <p>
                Single-coach workspace · GRID match data licensed for the
                hackathon period. Local use only.
              </p>
              <p>
                STRATOS is not endorsed by Riot Games, Cloud9 or GRID. VALORANT
                assets © Riot Games, Inc.
              </p>
            </div>
          </section>
        </div>
      );
    if (!w.games.length && !(section === "replay" && rid))
      return (
        <Empty>
          No completed rounds match these filters.
          <button onClick={() => set(initial(f.team))}>Reset filters</button>
        </Empty>
      );
    switch (section) {
      case "dashboard":
        return <Overview w={w} />;
      case "utility":
      case "tactical-map":
        return (
          <Utility
            w={w}
            tactical={section === "tactical-map"}
            key={query(f) + w.map}
          />
        );
      case "scouting":
        return (
          <>
            <Metrics w={w} />
            <section className="panel">
              <header>
                <h2>Series &amp; agent selection</h2>
              </header>
              <Summary w={w} m={w.a.series_metric} />
              <Compositions w={w} />
              <details className="pad">
                <summary>Agent picks across represented maps</summary>
                {w.a.agent_metrics.map((m) => (
                  <div key={m.label} className="agentMetric">
                    <Agent name={m.label} />
                    <Summary w={w} m={m} />
                  </div>
                ))}
              </details>
            </section>
            <div className="grid">
              <Insights w={w} />
              <Roster w={w} />
            </div>
            <Matches w={w} />
          </>
        );
      case "operator":
        return <Weapons w={w} key={query(f) + w.map} />;
      case "patterns":
      case "self-scouting":
        return <Patterns w={w} self={section === "self-scouting"} />;
      case "compare":
        return <Compare w={w} key={query(f)} />;
      case "replay":
        return (
          <Review w={w} rid={rid || w.a.rounds.at(-1)!.rid} set={select} />
        );
      case "assistant":
        return <Assistant key={query(f)} w={w} />;
    }
  }
  return (
    <div
      className={"shell " + (collapsed ? "slim " : "") + (open ? "open" : "")}
    >
      {open && (
        <button
          aria-label="Dismiss menu"
          className="dismiss"
          onClick={() => setOpen(false)}
        />
      )}
      <aside>
        <Logo />
        <button
          className="sideSearch"
          title="Search workspace"
          onClick={() => setSearch(true)}
        >
          <Search size={15} />
          Search…<kbd>Ctrl K</kbd>
        </button>
        {c && restored && !touring() && (
          <button
            className="sideSearch"
            title="Start guided demo"
            onClick={() => {
              const url = demoUrl(c.games);
              if (url) window.open(url, "_blank", "noopener");
              else window.alert("No eligible historical matchup available.");
            }}
          >
            Start guided demo
          </button>
        )}
        <nav>
          {Object.entries(groups).map(([title, items]) => (
            <div key={title}>
              <button
                className="groupLabel"
                aria-expanded={!fold.includes(title)}
                onClick={() =>
                  foldGroup(
                    fold.includes(title)
                      ? fold.filter((n) => n !== title)
                      : [...fold, title],
                  )
                }
              >
                {title}
                <ChevronRight size={12} />
              </button>
              {!fold.includes(title) &&
                items.map((key) => {
                  const [id, original, Icon] = nav.find((n) => n[0] === key)!;
                  const name = analyst
                    ? original
                    : (
                        {
                          dashboard: "Overview",
                          scouting: "Opponent intelligence",
                          "tactical-map": "Tactical studio",
                        } as Record<string, string>
                      )[id] || original;
                  return (
                    <button
                      className={section === id ? "active" : ""}
                      title={name}
                      aria-label={name}
                      key={id}
                      aria-current={section === id ? "page" : undefined}
                      onClick={() => go(id)}
                    >
                      <Icon />
                      {name}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>
        <div className="sidebarBottom">
          <button className="status" onClick={() => go("settings")}>
            <Database />
            <div>
              <b>{info.data?.sample ? "Sample data" : "GRID data"}</b>
              <small>
                {c ? c.coverage.series + " series loaded" : "Connecting"}
              </small>
            </div>
            {c && <i />}
          </button>
        </div>
      </aside>
      <div className="main">
        <div role="banner" className="top">
          <button
            className="desktop"
            title="Toggle navigation"
            onClick={() => {
              collapse(!collapsed);
              remember("slim", !collapsed);
            }}
          >
            <PanelLeft />
          </button>
          <button
            className="mobile"
            aria-label="Open navigation"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </button>
          <i />
          <span>Workspace</span>
          <ChevronRight size={14} />
          <b>{label}</b>
          <div className="push modes">
            {["Coach", "Analyst"].map((v, i) => (
              <button
                key={v}
                aria-label={v + " mode"}
                aria-pressed={analyst === !!i}
                onClick={() => {
                  mode(!!i);
                  remember("analyst", !!i);
                  foldGroup(i ? [] : ["More tools"]);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <button
            className="search"
            title="Search"
            onClick={() => setSearch(true)}
          >
            <Search size={16} /> Search <kbd>Ctrl K</kbd>
          </button>
          <i />
          <button
            aria-label="Saved rounds"
            title="Saved rounds"
            disabled={!w}
            onClick={() => showBookmarks(true)}
          >
            <BookMarked />
          </button>
          <button
            aria-label="Workspace settings"
            className="avatar"
            onClick={() => go("settings")}
          >
            <Settings size={16} />
          </button>
        </div>
        <main>
          {restored && touring() && <Tour />}
          {info.data?.sample && (
            <p className="sampleNote" role="note">
              Sample data · fictional teams and players, made by a script. No
              GRID data.
            </p>
          )}
          <div className="heading">
            <div>
              <h1>{section === "dashboard" ? "Overview" : heading}</h1>
              {c && a && !special && (
                <span>
                  {distinct(games.map((g) => g.sid)).length} matches <i />{" "}
                  {games.length} maps <i /> {a.rounds.length.toLocaleString()}{" "}
                  rounds{" "}
                  {section === "dashboard" &&
                    games.length > 0 &&
                    " · Latest " + games[0].date}
                </span>
              )}
            </div>
            {!special && section !== "reports" && section !== "settings" && (
              <button
                className="primary push"
                disabled={!games.length && section !== "dashboard"}
                onClick={() =>
                  go(section === "dashboard" ? "match-preparation" : "reports")
                }
              >
                <Plus size={17} />
                {section === "dashboard"
                  ? "Prepare for a match"
                  : "Create report"}
              </button>
            )}
          </div>
          {team && !special && (
            <>
              <div className="filters flex">
                <Select
                  icon={<Shield className="blue" size={17} />}
                  name="Team"
                  value={f.team}
                  options={teams}
                  change={(v) => {
                    setRole("");
                    set(initial(v));
                    select("");
                    focus("");
                  }}
                />
                <Select
                  icon={<Users size={16} />}
                  name="Opponent"
                  empty="All opponents"
                  value={f.opponent}
                  options={opponents}
                  change={(v) => {
                    set({ ...initial(f.team), opponent: v || null });
                    select("");
                  }}
                />
                <Select
                  icon={<MapIcon size={16} />}
                  name="Map"
                  empty="All maps"
                  value={f.map}
                  options={distinct(candidates.map((g) => g.map))}
                  change={(v) => update({ map: v || null, ability: null })}
                />
                <Select
                  icon={<Layers3 size={16} />}
                  name="Side"
                  value={f.side}
                  empty="Both sides"
                  options={{ attacker: "Attack", defender: "Defense" }}
                  change={(v) =>
                    update({ side: (v as Filter["side"]) || null })
                  }
                />
                <button
                  className="btn push"
                  title="Date range"
                  onClick={() => setMore(true)}
                >
                  <CalendarDays size={16} />
                  {f.since || f.until ? "Date range" : "All time"}
                </button>
                <button
                  className="btn"
                  aria-pressed={more}
                  onClick={() => setMore(!more)}
                >
                  <SlidersHorizontal size={16} />
                  Filters{extra.length ? " (" + extra.length + ")" : ""}
                </button>
              </div>
              {more && (
                <div className="filters panel pad flex">
                  <Select
                    name="Tournament"
                    options={distinct(candidates.map((g) => g.tournament))}
                    empty="All tournaments"
                    value={f.tournament}
                    change={(v) => update({ tournament: v || null })}
                  />
                  <Select
                    name="Player"
                    options={keyMap(agents.map((p) => [p.pid, p.name]))}
                    empty="All players"
                    value={f.player}
                    change={(v) => update({ player: v || null, ability: null })}
                  />
                  <Select
                    name="Agent role"
                    value={role}
                    empty="All roles"
                    options={distinct(
                      agents.map((p) => agent(p.agent)?.role ?? "Unknown"),
                    )}
                    change={(v) => {
                      setRole(v);
                      if (f.agent && v && agent(f.agent)?.role !== v)
                        update({ agent: null, ability: null });
                    }}
                  />
                  <Select
                    name="Agent"
                    options={options(
                      distinct(
                        agents
                          .filter(
                            (p) =>
                              !role ||
                              p.agent === f.agent ||
                              (agent(p.agent)?.role ?? "Unknown") === role,
                          )
                          .map((p) => p.agent),
                      ),
                      agentName,
                    )}
                    empty="All agents"
                    value={f.agent}
                    change={(v) => update({ agent: v || null, ability: null })}
                  />
                  <Select
                    name="Patch"
                    empty="All patches"
                    options={distinct(candidates.map((g) => g.patch))}
                    value={f.patch}
                    change={(v) => update({ patch: v || null })}
                  />
                  <Select
                    name="Phase"
                    empty="All phases"
                    value={f.phase}
                    options={["buy", "early", "mid", "late"]}
                    change={(v) =>
                      update({ phase: (v as Filter["phase"]) || null })
                    }
                  />
                  <Select
                    name="Trade window"
                    options={{
                      3: "3s trade window",
                      5: "5s trade window",
                      8: "8s trade window",
                      10: "10s trade window",
                    }}
                    value={f.trade}
                    change={(v) => update({ trade: Number(v) })}
                  />
                  {(["since", "until", "start", "stop"] as const).map(
                    (k, i) => (
                      <label key={k}>
                        {["From", "Through", "Min sec", "Max sec"][i]}{" "}
                        <input
                          value={f[k] ?? ""}
                          type={i < 2 ? "date" : "number"}
                          onChange={(e) =>
                            update({
                              [k]: e.target.value
                                ? i < 2
                                  ? e.target.value
                                  : Number(e.target.value)
                                : null,
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
              )}
              {(extra.length > 0 || more) && (
                <div className="flex">
                  <button
                    className="link"
                    onClick={() => {
                      set(initial(f.team));
                      select("");
                    }}
                  >
                    <RotateCcw size={14} />
                    Reset
                  </button>
                  <small>{extra.join(" · ")}</small>
                </div>
              )}
            </>
          )}
          {c && !c.games.length ? (
            <>
              <Dataset />
              <Empty>
                No series imported. Run the ingestion command in
                docs/DATA_SETUP.md and refresh.
                <button onClick={() => retry(rev + 1)}>Refresh</button>
              </Empty>
            </>
          ) : w ? (
            <>
              {!special && a?.clipped && (
                <small>
                  Showing first 30,000 events. Narrow the date or map selection
                  for full point coverage.
                </small>
              )}
              {body(w)}
            </>
          ) : (
            <>
              {waitUI(error || issue, () => retry(rev + 1))}
              {issue && def && (
                <button
                  className="btn"
                  onClick={() => {
                    set(initial(def));
                    select("");
                    focus("");
                  }}
                >
                  Clear invalid filters
                </button>
              )}
            </>
          )}
        </main>
      </div>
      {bookmarks && w && (
        <Modal heading="Saved rounds" close={() => showBookmarks(false)}>
          {notes.data ? (
            <RoundList
              w={w}
              refs={Object.keys(notes.data).filter(
                (id) => notes.data?.[id].bookmarked,
              )}
            />
          ) : (
            waitUI(notes.error, () => retry(rev + 1))
          )}
        </Modal>
      )}
      {search && (
        <Modal heading="Search workspace" close={() => setSearch(false)}>
          <div className="pad">
            <input
              aria-label="Find a team or page"
              autoFocus
              placeholder="Find a player, team or page"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          {text.trim() &&
            Array.from(
              new Map(
                (c?.games ?? [])
                  .flatMap((g) => g.roster)
                  .filter((p) =>
                    p.name.toLowerCase().includes(text.trim().toLowerCase()),
                  )
                  .map((p) => [p.team + "/" + p.pid, p]),
              ).values(),
            )
              .slice(0, 12)
              .map((p) => (
                <button
                  className="row"
                  key={p.team + "/" + p.pid}
                  onClick={() => {
                    set({ ...initial(p.team), player: p.pid });
                    select("");
                    go("dashboard");
                  }}
                >
                  {p.name} · {teams[p.team]}
                </button>
              ))}
          {nav
            .filter((n) => n[1].toLowerCase().includes(text.toLowerCase()))
            .map(([id, n]) => (
              <button key={id} className="row" onClick={() => go(id)}>
                {n}
              </button>
            ))}
          {Object.entries(teams)
            .filter(([, n]) => n.toLowerCase().includes(text.toLowerCase()))
            .map(([id, n]) => (
              <button
                className="row"
                key={id}
                onClick={() => {
                  set(initial(id));
                  select("");
                  go("dashboard");
                }}
              >
                {n}
              </button>
            ))}
        </Modal>
      )}
      {proof && w && (
        <Modal heading={proof.heading} close={() => setProof(undefined)}>
          {pattern && match && (
            <>
              <p className="pad">
                {pattern.hits} of {pattern.total} eligible rounds ·{" "}
                {pattern.games} maps · {pattern.series} series. {pattern.later}{" "}
                {pattern.advice}
              </p>
              {!!selected.size && (
                <Board
                  compact
                  w={w}
                  game={match}
                  heading={
                    pattern.skill.endsWith(" kill")
                      ? "Engagements in cluster"
                      : "Casts in cluster"
                  }
                  points={w.a.points.filter((p) => selected.has(p.eid))}
                />
              )}
            </>
          )}
          {!!proof.refs.length && (
            <InspectRounds
              w={w}
              refs={proof.refs}
              events={pattern?.event_ids}
            />
          )}
          <RoundList
            w={{ ...w, play: (id) => play(id, proof.scope) }}
            refs={proof.refs}
          />
        </Modal>
      )}
    </div>
  );
}
