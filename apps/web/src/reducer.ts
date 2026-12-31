import { Point, kill } from "./lib";
export type Frame = {
  alive: Record<string, boolean>;
  positions: Record<string, Point>;
  winner?: string;
  freezeEnded?: boolean;
};
export function advance(state: Frame, e: Point): Frame {
  const next = {
    ...state,
    alive: { ...state.alive },
    positions: { ...state.positions },
  };
  if (e.kind === "round-ended-freezetime") next.freezeEnded = true;
  if (e.kind === "team-won-round") next.winner = e.actor;
  if (
    [kill, "player-selfkilled-player", "player-teamkilled-player"].includes(
      e.kind,
    )
  )
    next.alive[e.target] = false;
  if (e.kind.includes("revived")) next.alive[e.target] = true;
  if (e.x !== null) next.positions[e.actor] = e;
  return next;
}
export const initialFrame = (): Frame => ({ alive: {}, positions: {} });
export function checkpoints(events: Point[]) {
  const frames = [initialFrame()];
  let state = frames[0];
  events.forEach((e, i) => {
    state = advance(state, e);
    if ((i + 1) % 32 === 0) frames.push(state);
  });
  return (count: number) => {
    const n = Math.floor(count / 32);
    return events.slice(n * 32, count).reduce(advance, frames[n]);
  };
}
