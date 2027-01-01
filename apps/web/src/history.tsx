import { useState, useEffect } from "react";
import { metricSeries, type Workspace, percent } from "./lib";
import { storeReport, type SavedBrief } from "./brief";
export function Recent({ w }: { w: Workspace }) {
  const [saved, list] = useState<SavedBrief[]>([]),
    [error, set] = useState(false);
  useEffect(() => {
    storeReport()
      .then(list)
      .catch(() => set(true));
  }, []);
  return (
    <section className="panel">
      <header>
        <h2>Recent preparations</h2>
        <button className="push link" onClick={() => w.go("reports")}>
          Reports ↗
        </button>
      </header>
      {saved.slice(0, 3).map((item) => (
        <button
          className="row"
          key={item.id}
          onClick={() => {
            sessionStorage.setItem("openBrief", item.id);
            w.go("match-preparation");
          }}
        >
          {item.name}
          <small className="push">{item.id.slice(0, 10)}</small>
        </button>
      ))}
      {!saved.length && (
        <p>
          {error
            ? "Browser history unavailable."
            : "Save a preparation to return to it here."}
        </p>
      )}
      <button className="row" onClick={() => w.go("match-preparation")}>
        Continue preparation ↗
      </button>
      <button className="row" onClick={() => w.go("bookmarks")}>
        View bookmarks ↗
      </button>
    </section>
  );
}
export function History({ w }: { w: Workspace }) {
  const [index, set] = useState(1),
    [at, move] = useState<number>();
  const gs = Array.from(new Set(w.a.rounds.map((r) => r.gid))),
    dates = new Map(w.games.map((g) => [g.gid, g.date]));
  const vals =
    index === 4
      ? gs.map((_, i) => {
          const rounds = w.a.rounds.filter((r) =>
            gs.slice(Math.max(0, i - 4), i + 1).includes(r.gid),
          );
          return rounds.reduce((v, r) => v + r.casts, 0) / rounds.length;
        })
      : metricSeries(w.a, index);
  const last = vals.length - 1,
    i = Math.min(last, at ?? last),
    v = vals[i],
    upper =
      index === 4
        ? Math.max(1, Math.ceil(Math.max(...vals.map((n) => n ?? 0))))
        : 1;
  const x = (j: number) => (last ? (j * 1000) / last : 500),
    y = (n: number) => 200 - (n / upper) * 190;
  const fmt = (n: number | null) =>
    n == null ? "Unavailable" : index === 4 ? n.toFixed(2) : percent(n, 1);
  const ids = gs.slice(Math.max(0, i - 4), i + 1);
  const open = () =>
    w.evidence(
      "Rolling history · " + fmt(v) + " · " + dates.get(gs[i]),
      w.a.rounds.filter((r) => ids.includes(r.gid)).map((r) => r.rid),
    );
  return (
    <section className="panel trend">
      <div className="flex">
        <div>
          <small>Performance over time</small>
          <h2>{fmt(v)}</h2>
        </div>
        <select
          aria-label="Performance metric"
          className="push"
          value={index}
          onChange={(e) => set(+e.target.value)}
        >
          {[
            ...w.a.metrics.slice(0, 4).map((m) => m.label),
            "Casts per round",
          ].map((label, k) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="plot">
        <div className="axis">
          {[1, 0.75, 0.5, 0.25, 0].map((t) => (
            <span key={t}>
              {index === 4 ? +(t * upper).toFixed(1) : t * 100 + "%"}
            </span>
          ))}
        </div>
        <button
          title={"Inspect " + dates.get(gs[i]) + " " + fmt(v)}
          onClick={open}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            move(
              Math.round(
                last *
                  Math.min(
                    1,
                    Math.max(0, (e.clientX - rect.left) / rect.width),
                  ),
              ),
            );
          }}
          onKeyDown={(e) => {
            if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
              e.preventDefault();
              move(
                Math.max(
                  0,
                  Math.min(last, i + (e.key === "ArrowLeft" ? -1 : 1)),
                ),
              );
            }
          }}
        >
          <svg
            viewBox="0 0 1000 210"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="fade" x2="0" y2="1">
                <stop stopColor="#ddd" stopOpacity=".24" />
                <stop offset="100%" stopColor="#ddd" stopOpacity=".01" />
              </linearGradient>
            </defs>
            {[10, 57.5, 105, 152.5, 200].map((h) => (
              <path key={h} d={"M0 " + h + "H1000"} stroke="#242426" />
            ))}
            {vals.map((n, j) => {
              const prev = vals[j - 1];
              if (n == null || prev == null) return null;
              const d =
                "M" + x(j - 1) + " " + y(prev) + " L" + x(j) + " " + y(n);
              return (
                <g key={j}>
                  <path d={d + " V200 H" + x(j - 1) + " Z"} fill="url(#fade)" />
                  <path
                    d={d}
                    stroke="#dbdbdf"
                    strokeWidth="1.6"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
            <path
              d={"M" + x(i) + " 0V200"}
              stroke="#86868e"
              strokeDasharray="4 3"
            />
          </svg>
          {v != null && (
            <i style={{ left: x(i) / 10 + "%", top: y(v) / 2.1 + "%" }} />
          )}
          {last >= 5 && (
            <span aria-hidden="true" className="ticks">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <span
                  key={f}
                  style={{
                    visibility:
                      Math.abs(i / last - f) < 0.14 ? "hidden" : "visible",
                  }}
                >
                  {dates.get(gs[Math.round(f * last)])?.slice(5)}
                </span>
              ))}
            </span>
          )}
          <span
            className="cursorDate"
            style={{ left: "clamp(44px," + x(i) / 10 + "%,100% - 44px)" }}
          >
            {dates.get(gs[i])}
          </span>
          <span className="srText">
            Inspect {fmt(v)}. Use arrow keys to move between dates.
          </span>
        </button>
      </div>
      <div className="flex">
        <small>
          {ids.length} map{ids.length === 1 ? "" : "s"} ending{" "}
          {dates.get(gs[i])} · rolling window up to five
        </small>
        <button className="push link" onClick={open}>
          Review rounds ↗
        </button>
      </div>
    </section>
  );
}
