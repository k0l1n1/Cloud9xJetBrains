import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { Agent } from "./agent-ui";
import { agentName } from "./agents";
import {
  calls,
  callText,
  type Checked,
  type Finding,
  type PastMatch,
  type Scope,
  type Task,
} from "./brief";
import { request } from "./lib";
import { heading, pct, sides, type Show } from "./signature";

export function CallSheet({
  name,
  habits,
  tasks,
  words,
  assign,
  inspect,
}: {
  name: string;
  habits: Finding[];
  tasks: Record<string, Task>;
  words: (f: Finding) => { cue: string; action: string; backup: string };
  assign: (f: Finding, who: string) => void;
  inspect: (f: Finding) => void;
}) {
  const [message, set] = useState("");
  const groups = calls(habits, tasks, words);
  async function copy() {
    try {
      await navigator.clipboard.writeText(callText(name, groups));
      set("Copied. Share it before the match, not during it.");
    } catch {
      set("The browser blocked copying. Use One-page PDF instead.");
    }
  }
  return (
    <section className="panel pad stack planSlot callSheet" data-part>
      <div className="flex">
        <h2>Team call sheet</h2>
        <button
          className="btn push"
          disabled={!groups.length}
          onClick={() => void copy()}
        >
          <Copy size={14} /> Copy for the team
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {!groups.length && (
        <p>
          Nothing to call yet. Widen the sample or open Map and rounds for
          weaker patterns.
        </p>
      )}
      <div className="sides">
        {groups.map((g) => (
          <div key={g.side}>
            <h3>{g.side}</h3>
            <ol>
              {g.calls.map((c) => (
                <li key={c.f.pattern_id}>
                  <button className="link cue" onClick={() => inspect(c.f)}>
                    <Agent name={c.f.agent} size={20} /> {c.cue}
                  </button>
                  <b>{c.action}</b>
                  <label>
                    Who
                    <input
                      value={c.who}
                      placeholder="Assign a player"
                      onChange={(e) => assign(c.f, e.target.value)}
                    />
                  </label>
                  <small>Backup · {c.backup}</small>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

const tone: Record<string, string> = {
  "Seen again": "good",
  "Not repeated": "bad",
};
const testable = (h: Checked) => h.outcome in tone;

function Summary({ matches }: { matches: PastMatch[] }) {
  const habits = matches.flatMap((m) => m.habits),
    used = habits.filter(testable),
    hit = used.filter((h) => h.outcome === "Seen again").length;
  const sum = (f: (h: Checked) => number) => used.reduce((a, h) => a + f(h), 0);
  const total = sum((h) => h.total);
  return (
    <div className="verdictBar">
      <div>
        <strong>{used.length ? `${hit} of ${used.length}` : "—"}</strong>
        <span>testable habits seen again</span>
      </div>
      {total > 0 && (
        <>
          <div>
            <strong>{pct(sum((h) => h.hits) / total)}</strong>
            <span>of rounds in these matches</span>
          </div>
          <div>
            <strong className="muted">
              {pct(sum((h) => h.peer * h.total) / total)}
            </strong>
            <span>would be normal for other teams</span>
          </div>
        </>
      )}
      {habits.length > used.length && (
        <p>
          {habits.length - used.length} more could not be tested. The player had
          another role or too few rounds.
        </p>
      )}
    </div>
  );
}

/** Honest proof. Each report is rebuilt from the days before a match the app has since seen. */
export function PastMatches({
  scope,
  team,
  show,
}: {
  scope: Scope;
  team: string;
  show: Show;
}) {
  const [found, add] = useState<PastMatch[]>([]),
    [wanted, want] = useState<number>(),
    [error, fail] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    async function run() {
      try {
        let sids = [""];
        for (let i = 0; i < sids.length; i++) {
          const r = await request<{
            matches: string[];
            result: PastMatch | null;
          }>(
            "/preparation/check",
            "POST",
            { ...scope, match: sids[i] },
            abort.signal,
          );
          if (abort.signal.aborted) return;
          sids = r.matches;
          want(sids.length);
          if (r.result) add((all) => [...all, r.result!]);
        }
      } catch (e) {
        if (!abort.signal.aborted) fail(String(e));
      }
    }
    void run();
    return () => abort.abort();
  }, [scope]);
  const done = wanted != null && found.length >= wanted;
  return (
    <section className="panel pad stack pastMatches">
      <h2>Would this have helped before their last matches?</h2>
      <p>
        For each match, STRATOS scouts {team} again using only earlier days,
        then opens the real match and counts what they did.
      </p>
      {error && <p role="alert">{error}</p>}
      {found.length > 0 && <Summary matches={found} />}
      {found.map((m) => (
        <article key={m.sid}>
          <header>
            <b>
              {m.date} · against {m.against}
            </b>
            <small>
              {m.series
                ? `Scouted from ${m.series} earlier series, ${m.first} to ${m.last}`
                : "No earlier series to scout from"}
            </small>
          </header>
          {!m.habits.length && m.series > 0 && (
            <p>The report would have shown no clear habit for this match.</p>
          )}
          {m.habits.map((h) => (
            <button
              key={h.player + h.side + h.title}
              className="row"
              disabled={!h.eligible.length}
              onClick={() =>
                show({
                  name: `${h.name} · ${heading(h)} · ${h.hits}/${h.total}`,
                  ids: h.refs.length ? h.refs : h.eligible,
                  events: h.events,
                  detail: h.refs.length
                    ? `Rounds from ${m.date} where the predicted habit appeared.`
                    : `The predicted habit did not appear. These are the ${h.total} rounds checked.`,
                })
              }
            >
              <Agent name={h.agent} size={22} />
              <span>
                {h.name} · {heading(h)} · {sides[h.side]}
                <small>
                  Report said {pct(h.before.hits / h.before.total)} of{" "}
                  {agentName(h.agent)} rounds · other teams {pct(h.peer)}
                </small>
              </span>
              <span className="push">
                {h.total > 0 && `${h.hits}/${h.total} rounds`}
              </span>
              <em className={tone[h.outcome] ?? ""}>{h.outcome}</em>
            </button>
          ))}
        </article>
      ))}
      {!done && !error && (
        <p role="status">
          Scouting{wanted ? ` match ${found.length + 1} of ${wanted}` : ""}…
        </p>
      )}
      {done && !wanted && <p>No earlier matches for these filters.</p>}
      <small>
        Seen again means at least two rounds and 10 points above other teams, in
        at least 8 rounds on that side. A habit returning does not show that
        answering it wins rounds.
      </small>
    </section>
  );
}
