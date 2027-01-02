import type { components } from "./api";
import { useEffect, useState } from "react";
export type S = components["schemas"];
export type Filter = S["Filters"];
export type Analysis = S["Analysis"];
export type Game = S["Game"];
export type Point = S["Event"];
export type Workspace = {
  analyst?: boolean;
  a: Analysis;
  c: S["Catalog"];
  f: Filter;
  update: (patch: Partial<Filter>) => void;
  go: (section: string) => void;
  evidence: (title: string, refs: string[], scope?: Filter) => void;
  play: (rid: string, scope?: Filter) => void;
  games: Game[];
  names: Record<string, string>;
  map: string;
  focus: (value: string) => void;
  team: string;
};
export const title = (s: string) =>
  s.replaceAll("-", " ").replace(/\b\w/g, (x) => x.toUpperCase());
export const percent = (n: number, d: number) =>
  d ? ((n * 100) / d).toFixed(1) + "%" : "—";
export const distinct = (a: string[]) => Array.from(new Set(a)).sort();
export const initial = (team: string): Filter => ({
  team,
  weapon: "operator",
  radius: 400,
  trade: 5,
});
export const opponent = (g: Game, t: string) =>
  Object.keys(g.teams).find((i) => i !== t)!;
export function query(f: Filter) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(f))
    if (v != null && v !== "") params.set(k, String(v));
  return "/dashboard/overview?" + params;
}
export async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  if (
    typeof window !== "undefined" &&
    (new URLSearchParams(location.search).get("tour") === "1" ||
      window.name === "stratos-temporary-tour") &&
    method !== "GET" &&
    ![
      "/preparation",
      "/preparation/peers",
      "/preparation/scout",
      "/preparation/ask",
      "/similar",
      "/assistant/query",
    ].includes(path)
  )
    throw Error("Server edits disabled in demo");
  const timeout = AbortSignal.timeout(30000);
  const send = () =>
    fetch("/api/v1" + path, {
      method,
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  let r = await send();
  // Retry a single idempotent read after a dropped proxy connection.
  if (
    method === "GET" &&
    !signal?.aborted &&
    ([502, 503, 504].includes(r.status) ||
      (r.status === 500 && !r.headers.get("content-type")?.includes("json")))
  ) {
    await r.body?.cancel();
    r = await send();
  }
  if (!r.ok) {
    const error = await r.json().catch(() => null);
    throw Error(
      typeof error?.detail === "string"
        ? error.detail
        : r.status === 422
          ? "Invalid filter combination. Check dates and time ranges."
          : "Could not reach STRATOS API (" + r.status + ").",
    );
  }
  return r.json();
}
export function useData<T>(
  path: string,
  version = 0,
): { data?: T; error?: string } {
  const [state, set] = useState<{ key: string; data?: T; error?: string }>({
    key: "",
  });
  const key = path + "#" + version;
  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    const timer = setTimeout(
      () =>
        request<T>(path, "GET", undefined, ctrl.signal)
          .then((data) => {
            if (!ctrl.signal.aborted) set({ key, data });
          })
          .catch((err) => {
            if (!ctrl.signal.aborted) set({ key, error: String(err) });
          }),
      80,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [path, key]);
  return state.key === key ? state : {};
}
export function splitTime(sec: number) {
  return (
    (sec < 0 ? "−" : "") +
    Math.floor(Math.abs(sec) / 60) +
    ":" +
    String(Math.floor(Math.abs(sec) % 60)).padStart(2, "0")
  );
}
export const cast = "player-used-ability";
export const kill = "player-killed-player";
export function color(i: number) {
  return ["#38bdf8", "#34d399", "#a78bfa", "#fbbf24"][i % 4];
}
export const metricSeries = (a: Analysis, index: number) => {
  const games = new Map<string, S["Round"][]>();
  for (const r of a.rounds) games.set(r.gid, [...(games.get(r.gid) || []), r]);
  return [...games.values()].map((group, i, all) => {
    const sample = all.slice(Math.max(0, i - 4), i + 1);
    const vals =
      index === 0
        ? sample.map((g) => a.metrics[0].refs.includes(g.at(-1)!.rid))
        : sample
            .flat()
            .map((r) =>
              index === 1
                ? r.win
                : index === 2
                  ? r.opening
                  : r.owners === null
                    ? null
                    : !!r.owners.length,
            )
            .filter((v) => v !== null);
    return vals.length ? vals.filter(Boolean).length / vals.length : null;
  });
};
