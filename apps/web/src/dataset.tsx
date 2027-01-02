import { useEffect, useState } from "react";
import { Database, Download, RefreshCw, ShieldCheck, Play } from "lucide-react";
import { useData, percent } from "./lib";

type Stats = {
  managed: boolean;
  indexed: number;
  available: number;
  downloaded: number;
  verified: number | null;
  imported: number;
  excluded: number | null;
  failed: number;
  remaining: number;
  games: number;
  teams: number;
  players: number;
  tournaments: number;
  rounds: number;
  events: number;
  casts: number;
  located: number;
  bytes: number;
  database: number;
  last: number;
  errors: { sid: string; error: string }[];
  running: boolean;
  validation: string;
  speed: number;
  eta: number | null;
  mode: string;
};
function size(n: number) {
  return (
    (n / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 }) +
    " MiB"
  );
}
function format(n: number | null) {
  return n == null ? "—" : n.toLocaleString();
}

export function Dataset() {
  const [version, setVersion] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error } = useData<Stats>("/dataset/status", version);
  const [last, retain] = useState<Stats>();
  const d = data || last;
  useEffect(() => {
    if (!data?.running) return;
    const id = setTimeout(() => {
      retain(data);
      setVersion((n) => n + 1);
    }, 6000);
    return () => clearTimeout(id);
  }, [data]);
  function refresh() {
    retain(d);
    setVersion((v) => v + 1);
  }
  async function job(action: "validate" | "retry" | "resume" | "release") {
    if (
      new URLSearchParams(location.search).get("tour") === "1" ||
      window.name === "stratos-temporary-tour"
    ) {
      setMessage("Dataset edits disabled in demo");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/v1/dataset/" + action, {
        method: "POST",
        headers: { "X-Stratos-Local": "1" },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw Error((await res.json()).detail || "Operation failed");
      if (action === "release") {
        const result = await res.json();
        setMessage(
          (result.current
            ? "Installed revision matches. "
            : "Release review required before importing. ") +
            result.new +
            " new series · " +
            result.absent +
            " absent · " +
            result.revision.slice(0, 10),
        );
        return;
      }
      setMessage("Job started. Refresh imports when it finishes.");
      refresh();
    } catch (err) {
      setMessage(String(err));
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!d) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ ...d, errors: undefined }, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "stratos-quality-summary.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <section className="panel dataset">
      <header>
        <Database size={17} className="blue" />
        <h2>Dataset management</h2>
        <button className="link push" onClick={refresh}>
          <RefreshCw size={14} />
          Refresh status
        </button>
      </header>
      <div className="pad stack">
        {d?.managed && (
          <button
            className="btn"
            disabled={busy || d.running}
            onClick={() => job("release")}
          >
            Check official GRID release
          </button>
        )}
        {error && <span role="alert">{error}</span>}
        {!d && !error && <span role="status">Reading local checkpoints…</span>}
        {d && (
          <>
            <div className="flex">
              <strong>{d.managed ? d.validation : "Local import"}</strong>
              <small className="push">
                {d.managed
                  ? format((d.verified ?? 0) + (d.excluded ?? 0)) +
                    " / " +
                    format(d.indexed) +
                    " series reviewed"
                  : "Managed storage is not configured"}
              </small>
            </div>
            {d.managed && (
              <>
                <progress
                  aria-label="Series reviewed"
                  value={(d.verified ?? 0) + (d.excluded ?? 0)}
                  max={d.indexed || 1}
                />
                <div className="dataCounts">
                  {Object.entries({
                    Indexed: d.indexed,
                    Available: d.available,
                    Downloaded: d.downloaded,
                    Imported: d.imported,
                    Verified: d.verified,
                    Excluded: d.excluded,
                    Failed: d.failed,
                    Remaining: d.remaining,
                  }).map(([k, v]) => (
                    <div key={k}>
                      <small>{k}</small>
                      <b>{format(v)}</b>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="dataCounts totals">
              {Object.entries({
                Tournaments: d.tournaments,
                Teams: d.teams,
                Players: d.players,
                Games: d.games,
                Rounds: d.rounds,
                Events: d.events,
                Casts: d.casts,
                "Origins mapped": percent(d.located, d.casts),
              }).map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{typeof v === "number" ? format(v) : v}</b>
                </div>
              ))}
            </div>
            {d.managed && (
              <>
                <div className="flex">
                  <small>Feeds and state · {size(d.bytes)}</small>
                  <small>Database · {size(d.database)}</small>
                  <small>
                    Last import ·{" "}
                    {d.last
                      ? new Date(d.last * 1000).toLocaleString()
                      : "Pending"}
                  </small>
                </div>
                <small>
                  {d.running
                    ? d.mode +
                      " · " +
                      (d.speed
                        ? d.speed.toFixed(2) + " series/s"
                        : "Estimating speed") +
                      (d.eta
                        ? " · about " + Math.ceil(d.eta / 60) + " min left"
                        : "")
                    : "Idle · No time estimate"}
                </small>
                {d.errors.length > 0 && (
                  <details>
                    <summary>View import errors ({d.errors.length})</summary>
                    <div className="scroll">
                      {d.errors.map((e) => (
                        <p key={e.sid}>
                          {e.sid} · {e.error}
                        </p>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}
            <div className="flex">
              {d.managed && (
                <>
                  <button
                    className="primary"
                    disabled={busy || d.running || !d.remaining}
                    onClick={() => job("resume")}
                  >
                    <Play size={14} />
                    Resume ingestion
                  </button>
                  <button
                    className="btn"
                    disabled={busy || d.running || !d.failed}
                    onClick={() => job("retry")}
                  >
                    Retry failed imports
                  </button>
                  <button
                    className="btn"
                    disabled={busy || d.running}
                    onClick={() => job("validate")}
                  >
                    <ShieldCheck size={15} />
                    Validate dataset
                  </button>
                </>
              )}
              <button className="btn" onClick={download}>
                <Download size={15} />
                Export quality summary
              </button>
            </div>
            <span role="status">{message}</span>
          </>
        )}
      </div>
    </section>
  );
}
