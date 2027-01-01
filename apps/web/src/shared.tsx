import { ChevronDown, ChevronRight, X, Search } from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useEffect, useState } from "react";
import { title, percent, S, Workspace, Game, opponent } from "./lib";
import { reference } from "./coords";
import catalog from "./catalog.json";
export function Select({
  name,
  value,
  options,
  change,
  icon,
  empty,
}: {
  name: string;
  value?: string | number | null;
  options: string[] | Record<string, string>;
  change: (v: string) => void;
  icon?: ReactNode;
  empty?: string;
}) {
  const [find, show] = useState(false),
    [term, type] = useState("");
  const entries = Array.isArray(options)
    ? options.map((v) => [v, title(v)])
    : Object.entries(options);
  const matches = find
    ? entries.filter(([, label]) =>
        label.toLowerCase().includes(term.toLowerCase()),
      )
    : [];
  return (
    <>
      <label className="select">
        {icon}
        <span>
          {entries.find((e) => e[0] === String(value))?.[1] || empty || name}
        </span>
        <ChevronDown size={14} />
        <select
          aria-label={name}
          value={value ?? ""}
          onChange={(e) => change(e.target.value)}
        >
          {empty && <option value="">{empty}</option>}
          {entries.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {entries.length >= 30 && (
        <button
          type="button"
          className="btn"
          aria-label={"Search " + name}
          onClick={() => {
            type("");
            show(true);
          }}
        >
          <Search size={15} />
        </button>
      )}
      {find && (
        <Modal heading={"Search " + name} close={() => show(false)}>
          <div className="pad">
            <input
              aria-label={"Find " + name}
              autoFocus
              value={term}
              onChange={(e) => type(e.target.value)}
            />
          </div>
          <div className="scroll">
            {matches.slice(0, 60).map(([key, label]) => (
              <button
                key={key}
                className="row"
                onClick={() => {
                  change(key);
                  show(false);
                }}
              >
                {label}
              </button>
            ))}
            {!matches.length && <Empty>No matches.</Empty>}
            {matches.length > 60 && (
              <small className="pad">
                Showing 60 of {matches.length}. Refine your search.
              </small>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
export function Modal({
  heading,
  close,
  children,
}: {
  heading: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={heading}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2>{heading}</h2>
          <button aria-label="Close" onClick={close}>
            <X size={17} />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty" role="status">
      {children}
    </div>
  );
}
export function Agent({ name }: { name: string }) {
  const key = name.replace(/[^a-z]/gi, "").toLowerCase();
  return catalog.agents.includes(key) ? (
    <img className="agent" alt={name} src={"/catalog/" + key + ".png"} />
  ) : (
    <span className="initial">{title(key).slice(0, 2)}</span>
  );
}
export function Thumb({ name }: { name: string }) {
  const [failed, fail] = useState("");
  const url = reference(name)?.thumbnail?.url;
  return url && failed !== url ? (
    <img
      className="thumb"
      loading="lazy"
      onError={() => fail(url)}
      src={url}
      alt=""
    />
  ) : (
    <span className="initial">{title(name).slice(0, 2)}</span>
  );
}
export function RoundList({ w, refs }: { w: Workspace; refs: string[] }) {
  const gs = new Map(w.c.games.map((g) => [g.gid, g]));
  return refs.length ? (
    <div className="scroll">
      {refs.map((id) => {
        const g = gs.get(id.split(".")[0]);
        return g ? (
          <button key={id} className="row" onClick={() => w.play(id)}>
            <Thumb name={g.map} />
            <b>
              {title(g.map)} · R{id.split(".")[1]}
            </b>
            <span>{Object.values(g.teams).join(" vs ")}</span>
            <small className="push">{g.date}</small>
            <ChevronRight size={15} />
          </button>
        ) : (
          <div className="row" key={id}>
            Round unavailable in this import · {id}
          </div>
        );
      })}
    </div>
  ) : (
    <Empty>No supporting rounds in this selection.</Empty>
  );
}
export function Summary({ m, w }: { m: S["Metric"]; w: Workspace }) {
  return (
    <button
      className="row"
      title={m.definition}
      onClick={() => w.evidence(m.definition, m.refs, w.f)}
    >
      <b>{m.label}</b>
      <span className="push">
        {m.hits} / {m.total}
      </span>
      <strong>{percent(m.hits, m.total)}</strong>
      <ChevronRight size={15} />
    </button>
  );
}
export const gameLabel = (g: Game, team: string) =>
  title(g.map) + " · vs " + g.teams[opponent(g, team)] + " · " + g.date;
