import { useState, type KeyboardEvent, type ReactNode } from "react";

const views = {
  plan: "Game plan",
  check: "Past match check",
  operator: "Operator",
  rounds: "Round situations",
  map: "Map and rounds",
  profile: "Team profile",
  ask: "Ask",
};
export type ViewId = keyof typeof views;

export function Tabs({
  view,
  look,
  self,
}: {
  view: ViewId;
  look: (v: ViewId) => void;
  self: boolean;
}) {
  const ids = (Object.keys(views) as ViewId[]).filter(
    (id) => !self || id !== "check",
  );
  function move(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = ids[(ids.indexOf(view) + step + ids.length) % ids.length];
    look(next);
    document.getElementById("tab-" + next)?.focus();
  }
  return (
    <div className="viewTabs" role="tablist" aria-label="Report sections">
      {ids.map((id) => (
        <button
          key={id}
          id={"tab-" + id}
          role="tab"
          aria-selected={view === id}
          aria-controls={"view-" + id}
          tabIndex={view === id ? 0 : -1}
          onKeyDown={move}
          onClick={() => look(id)}
        >
          {views[id]}
        </button>
      ))}
    </div>
  );
}

/** Built on first visit, then kept, so map drawings and answers survive a tab change. */
export function View({
  id,
  view,
  all,
  children,
}: {
  id: ViewId;
  view: ViewId;
  all: boolean;
  children: ReactNode;
}) {
  const shown = all || view === id;
  const [seen, mark] = useState(shown);
  if (shown && !seen) mark(true);
  return (
    <div
      id={"view-" + id}
      role="tabpanel"
      aria-label={views[id]}
      className="stack view"
      hidden={!shown}
    >
      {seen && children}
    </div>
  );
}
