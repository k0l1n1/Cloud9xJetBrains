import { useState, useEffect } from "react";
import { reference } from "./coords";
import { useData, title, percent, distinct, type Workspace } from "./lib";
type Health = {
  slug: string;
  rounds: number;
  casts: number;
  origins: number;
  positions: number;
  kills: number;
  located: number;
  outside: number;
};
function HealthRow({
  w,
  map,
  stats,
}: {
  w: Workspace;
  map: string;
  stats?: Health;
}) {
  const games = w.c.games.filter((g) => g.map === map),
    latest = games[0],
    spec = reference(map);
  const [state, set] = useState("Checking");
  useEffect(() => {
    if (!spec) return;
    let live = true;
    Promise.all(
      [spec.minimap, spec.thumbnail].map(async (asset) => {
        const img = new Image();
        img.src = asset.url;
        await img.decode();
        if (
          img.naturalWidth !== asset.size[0] ||
          img.naturalHeight !== asset.size[1]
        )
          throw Error();
      }),
    ).then(
      () => {
        if (live) set("Ready");
      },
      () => {
        if (live) set("Missing artwork");
      },
    );
    return () => {
      live = false;
    };
  }, [spec]);
  const team = games.some((g) => w.f.team in g.teams)
    ? w.f.team
    : Object.keys(latest.teams)[0];
  const status = !spec
    ? "Unknown identity"
    : !spec.transform
      ? "Missing calibration"
      : state !== "Ready"
        ? state
        : !stats?.located
          ? "Needs review"
          : "Limited";
  return (
    <tr>
      <td>
        <details>
          <summary>
            {state === "Ready" && (
              <img className="thumb" src={spec?.thumbnail.url} alt="" />
            )}{" "}
            {title(map)}
          </summary>
          <p>
            Latest {latest.date} ·{" "}
            {distinct(games.map((g) => g.patch)).join(", ")}
          </p>
          <p>
            Checked {spec?.lastVerified ?? "—"} ·{" "}
            {spec?.source ?? "No reference"} · {spec?.orientation}
          </p>
          <p>
            Freeze positions {stats?.positions ?? "—"} · kill origins{" "}
            {stats?.kills ?? "—"} · casts{" "}
            {stats ? stats.origins + " / " + stats.casts : "—"}
          </p>
          <p>
            Outside image{" "}
            {stats && spec?.transform
              ? stats.outside +
                " / " +
                stats.located +
                " (" +
                percent(stats.outside, stats.located) +
                ")"
              : "—"}
          </p>
          <a
            className="link"
            href={"/tactical-map?" + new URLSearchParams({ map, team })}
          >
            Open tactical map
          </a>
        </details>
      </td>
      <td>{games.length}</td>
      <td>{stats?.rounds ?? "—"}</td>
      <td>{spec ? state : "—"}</td>
      <td>{spec?.calibrationStatus ?? "—"}</td>
      <td>{stats ? percent(stats.origins, stats.casts) : "—"}</td>
      <td>{status}</td>
    </tr>
  );
}
export function MapHealth({ w }: { w: Workspace }) {
  const [retry, refresh] = useState(0);
  const { data, error } = useData<Health[]>("/data/maps", retry);
  return (
    <section className="panel pad stack">
      <div className="flex">
        <h2>Map health</h2>
        <button className="btn push" onClick={() => refresh(retry + 1)}>
          Refresh & retry artwork
        </button>
      </div>
      <p>
        Coordinates show the share of casts with a recorded origin. Expand a map
        for diagnostics. Reference artwork may differ from historical layouts.
        Site labels are approximate.
      </p>
      {error ? (
        <p role="alert">
          Observation diagnostics unavailable. Retry after checking the API.
        </p>
      ) : (
        !data && <p role="status">Counting positions…</p>
      )}
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              {[
                "Map",
                "Games",
                "Rounds",
                "Artwork",
                "Calibration",
                "Coordinates",
                "Status",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {distinct(w.c.games.map((g) => g.map)).map((map) => (
              <HealthRow
                key={map + retry}
                w={w}
                map={map}
                stats={data?.find((s) => s.slug === map)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
