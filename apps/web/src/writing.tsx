import { agentName, skillName } from "./agents";
import { Agent, Skill, printReady } from "./agent-ui";
import { useState } from "react";
import { FileText, Sparkles, Send, Printer, Save, Trash2 } from "lucide-react";
import { request, Workspace, S, useData } from "./lib";
import { Empty, RoundList } from "./shared";
export function Reports({ w }: { w: Workspace }) {
  const [version, refresh] = useState(0);
  const [offset, page] = useState(0);
  const history = useData<S["Report"][]>(
    "/reports?limit=51&offset=" + offset,
    version,
  );
  const [doc, set] = useState<S["Report"]>(),
    [notes, edit] = useState(""),
    [name, rename] = useState(w.team + " · Scouting brief");
  const [status, message] = useState(""),
    [busy, working] = useState(false);
  function open(r?: S["Report"]) {
    set(r);
    edit(r?.notes || "");
    rename(r?.title || w.team + " · Scouting brief");
    message("");
  }
  async function save(del = false) {
    if (del && !window.confirm("Delete this report?")) return;
    try {
      working(true);
      if (doc && del) {
        await request("/reports/" + doc.id, "DELETE");
        open();
      } else {
        const r = doc
          ? await request<S["Report"]>("/reports/" + doc.id, "PATCH", {
              text: notes,
            })
          : await request<S["Report"]>("/reports", "POST", {
              title: name,
              notes,
              filters: w.f,
            });
        open(r);
        message("Saved locally");
      }
      if (!doc) page(0);
      else if (del && history.data?.length === 1)
        page(Math.max(0, offset - 50));
      refresh(version + 1);
    } catch (err) {
      message(String(err));
    } finally {
      working(false);
    }
  }
  const lines = doc?.lines || [
    ...w.a.summary,
    ...w.a.patterns
      .slice(0, 4)
      .map((p) => p.label + " · " + p.hits + "/" + p.total + ". " + p.advice),
  ];
  return (
    <div className="grid reportView">
      <section className="panel report">
        <header>
          <FileText size={18} />
          <h2>{doc ? "Saved report" : "New scouting report"}</h2>
          {doc && (
            <button
              className="link push"
              onClick={() => void printReady(".report")}
            >
              <Printer size={16} />
              Print / Save PDF
            </button>
          )}
        </header>
        <div className="pad stack">
          {doc ? (
            <h2 className="reportTitle">{name}</h2>
          ) : (
            <input
              aria-label="Report title"
              value={name}
              maxLength={100}
              onChange={(e) => rename(e.target.value)}
            />
          )}
          {(doc?.filters ?? w.f).agent && (
            <Agent eager name={(doc?.filters ?? w.f).agent!} />
          )}
          {(doc?.filters ?? w.f).ability && (
            <Skill eager target={(doc?.filters ?? w.f).ability!} />
          )}
          <small className="reportParams">
            {Object.entries(doc?.filters || w.f)
              .filter(([, v]) => v != null)
              .map(
                ([k, v]) =>
                  (k === "radius"
                    ? "cluster radius"
                    : k === "trade"
                      ? "trade window"
                      : k) +
                  " " +
                  (k === "agent"
                    ? agentName(String(v))
                    : k === "ability"
                      ? skillName(String(v))
                      : k === "player"
                        ? w.names[String(v)] || v
                        : k === "team" || k === "opponent"
                          ? w.c.games.find((g) => g.teams[String(v)])?.teams[
                              String(v)
                            ] || v
                          : k === "radius"
                            ? Number(v) / 100 + " m"
                            : k === "trade"
                              ? v + "s"
                              : v),
              )
              .join(" · ")}
          </small>
          <div className="brief">
            {doc && (
              <>
                <h3>{lines[0]}</h3>
                <p>{lines[1]}</p>
              </>
            )}
            <div className="briefMetrics">
              {lines.slice(doc ? 2 : 0, doc ? 12 : 10).map((s, i) => {
                const split = s.lastIndexOf(" · ");
                return (
                  <div key={i}>
                    <small>{s.slice(0, split)}</small>
                    <b>{s.slice(split + 3)}</b>
                  </div>
                );
              })}
            </div>
            <h2>Preparation notes</h2>
            {lines.slice(doc ? 12 : 10).map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </div>
          {doc && (
            <>
              <h2>Review rounds</h2>
              <RoundList
                w={{ ...w, play: (id) => w.play(id, doc.filters) }}
                refs={doc.refs}
              />
            </>
          )}
          <h2>Coach notes</h2>
          <textarea
            aria-label="Coach notes"
            value={notes}
            maxLength={5000}
            onChange={(e) => {
              edit(e.target.value);
              message("");
            }}
          />
          <div className="printOnly">{notes || "No additional notes."}</div>
          <small className="printOnly source">
            GRID · Historical match analysis · Private hackathon review
          </small>
          <div className="flex actions">
            <button
              className="primary"
              disabled={busy || !name.trim() || (!doc && !w.games.length)}
              onClick={() => save()}
            >
              <Save size={16} />
              {doc ? "Save notes" : "Generate & save"}
            </button>
            {doc && (
              <>
                <button className="btn" onClick={() => open()}>
                  New report
                </button>
                <button title="Delete report" onClick={() => save(true)}>
                  <Trash2 />
                </button>
              </>
            )}
            <span role="status">{status}</span>
          </div>
        </div>
      </section>
      <section className="panel">
        <header>
          <h2>Local history</h2>
        </header>
        {history.error && <Empty>{history.error}</Empty>}
        {offset > 0 && (
          <button className="btn" onClick={() => page(offset - 50)}>
            Newer reports
          </button>
        )}
        {history.data?.slice(0, 50).map((r) => (
          <button key={r.id} className="row" onClick={() => open(r)}>
            <FileText size={15} />
            <b>{r.title}</b>
            <small className="push">{r.created.slice(0, 10)}</small>
          </button>
        ))}
        {(history.data?.length ?? 0) > 50 && (
          <button className="btn" onClick={() => page(offset + 50)}>
            Older reports
          </button>
        )}
        {history.data?.length === 0 && (
          <Empty>Saved reports will appear here.</Empty>
        )}
      </section>
    </div>
  );
}
export function Assistant({ w }: { w: Workspace }) {
  const [history, set] = useState<{ q: string; response: S["Answer"] }[]>([]);
  const [q, edit] = useState(""),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  async function ask(question: string) {
    if (busy || !question.trim()) return;
    working(true);
    fail("");
    try {
      const response = await request<S["Answer"]>("/assistant/query", "POST", {
        question,
        filters: w.f,
      });
      set([{ q: question, response }, ...history]);
      edit("");
    } catch (e) {
      fail(String(e));
    } finally {
      working(false);
    }
  }
  return (
    <section className="panel stack pad">
      <div className="flex">
        <Sparkles size={18} className="blue" />
        <h2>Scout {w.team}</h2>
      </div>
      <span>
        Questions use the selected team and active filters. Local rules are
        available without a model.
      </span>
      <form
        className="flex"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input
          aria-label="Question"
          value={q}
          onChange={(e) => edit(e.target.value)}
          placeholder="Ask about utility, openings, trends or Operator use"
          maxLength={500}
        />
        <button disabled={busy || !q.trim()} className="primary">
          <Send size={16} />
          Ask
        </button>
      </form>
      <div className="flex filters">
        {[
          "Who holds the Operator?",
          "What should we prepare against this opponent?",
          "Which rounds should we review?",
          "Where do they use early utility?",
          "Which defensive setup repeats?",
          "Has utility changed recently?",
        ].map((s) => (
          <button className="btn" key={s} onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      {error && <span role="alert">{error}</span>}
      {busy && <span>Checking evidence…</span>}
      {history.map(({ q, response: r }, i) => (
        <div className="panel pad stack" key={i}>
          <h2>{q}</h2>
          <small>
            {r.mode} · {r.filters.map || "All maps"} ·{" "}
            {r.filters.side || "Both sides"}
          </small>
          <p>{r.text}</p>
          {r.measures?.map((m) => (
            <button
              key={m.label}
              className="row"
              title={m.definition}
              onClick={() => w.evidence(m.definition, m.refs, r.filters)}
            >
              {m.label}
              <strong className="push">
                {m.total ? m.hits + "/" + m.total : "Insufficient"}
              </strong>
            </button>
          ))}
          <small>{r.limitations}</small>
          <b>{r.next_action}</b>
          {!!r.refs.length && (
            <button
              className="link"
              onClick={() => w.evidence(q, r.refs, r.filters)}
            >
              Review {r.refs.length} rounds
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
