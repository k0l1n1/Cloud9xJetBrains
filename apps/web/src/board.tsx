import { workspaceStorage } from "./tour";
import { Agent, Skill } from "./agent-ui";
import {
  agent,
  agentName,
  ability,
  registry,
  version,
  skillName,
} from "./agents";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  Download,
  Expand,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Pencil,
  Undo2,
  Navigation,
  Map as MapIcon,
  X,
} from "lucide-react";
import { renderInk, translate, type Mark } from "./ink";
import { calibration, reference, scatter, inFrame, XY } from "./coords";
import {
  Game,
  Point,
  splitTime,
  title,
  Workspace,
  cast,
  distinct,
} from "./lib";
import { Select } from "./shared";

const tokens = new Map<string, Promise<HTMLImageElement>>();
function token(label: string) {
  const url = agent(label)?.portrait ?? ability(label)?.icon;
  if (!url) return;
  const cached = tokens.get(url);
  if (cached) return cached;
  const img = new Image();
  img.src = url + "?v=" + version;
  const pending = img.decode().then(() => img);
  tokens.set(url, pending);
  if (tokens.size > 32) tokens.delete(tokens.keys().next().value!);
  void pending.catch(() => tokens.delete(url));
  return pending;
}
const images = new Map<string, Promise<HTMLCanvasElement>>();
function getPlan(url: string, digest: string) {
  const map = url + "#" + digest;
  const cached = images.get(map);
  if (cached) {
    images.delete(map);
    images.set(map, cached);
    return cached;
  }
  const pending = new Promise<HTMLCanvasElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        if (img.naturalWidth !== img.naturalHeight)
          throw new Error("Invalid plan");
        const c = document.createElement("canvas");
        c.width = c.height = 1024;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0, 1024, 1024);
        const buf = ctx.getImageData(0, 0, 1024, 1024);
        for (let i = 0; i < buf.data.length; i += 4) {
          if (buf.data[i + 3] === 0) continue;
          const [r, g, b] = [buf.data[i], buf.data[i + 1], buf.data[i + 2]];
          const col =
            r > 225
              ? [174, 203, 228, 255]
              : r - b > 10 || g - b > 10
                ? [53, 84, 111, 240]
                : r >= 180
                  ? [0, 0, 0, 0]
                  : [48, 70, 94, 248];
          buf.data.set(col, i);
        }
        ctx.putImageData(buf, 0, 0);

        resolve(c);
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = reject;
    img.src = url;
  });
  images.set(map, pending);
  if (images.size > 6) images.delete(images.keys().next().value!);
  void pending.catch(() => {
    if (images.get(map) === pending) images.delete(map);
  });
  return pending;
}
const palette = [
  [18, 91, 245],
  [1, 154, 255],
  [30, 226, 237],
  [87, 239, 135],
  [249, 232, 60],
  [255, 134, 35],
  [255, 61, 53],
];
function density(points: XY[]) {
  const d = 360;
  const buf = new Float32Array(d * d);
  const radius = 15;
  for (const [u, v] of points) {
    const x = Math.round(u * d),
      y = Math.round(v * d);
    for (let i = -radius; i <= radius; i++)
      for (let j = -radius; j <= radius; j++) {
        if (x + i < 0 || x + i >= d || y + j < 0 || y + j >= d) continue;
        buf[x + i + (y + j) * d] += Math.exp(-(i * i + j * j) / 32);
      }
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = d;
  const c = canvas.getContext("2d")!,
    img = c.createImageData(d, d);
  const top = buf.reduce((a, b) => Math.max(a, b), 0) || 1;
  for (let i = 0; i < buf.length; i++) {
    const v = Math.min(1, Math.pow(buf[i] / top, 0.58) * 1.46);
    const t = v * (palette.length - 1),
      k = Math.min(5, Math.floor(t));
    for (let j = 0; j < 3; j++)
      img.data[i * 4 + j] =
        palette[k][j] * (1 - t + k) + palette[k + 1][j] * (t - k);
    img.data[i * 4 + 3] = Math.min(238, v * 650);
  }
  c.putImageData(img, 0, 0);
  return canvas;
}
export function Board(props: Parameters<typeof MapBoard>[0]) {
  return (
    <MapBoard
      key={JSON.stringify([props.game.map, props.w.f.team, props.game.bounds])}
      {...props}
    />
  );
}
function MapBoard({
  w,
  game,
  points,
  heading,
  lockMap = false,
  compact = false,
  players = false,
  detail = false,
}: {
  w: Workspace;
  game: Game;
  points: Point[];
  heading: string;
  lockMap?: boolean;
  compact?: boolean;
  players?: boolean;
  detail?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    container = useRef<HTMLDivElement>(null);
  const [draw, setDraw] = useState(false),
    [strokes, setStrokes] = useState<Mark[]>([]),
    [undo, back] = useState<Mark[][]>([]),
    [redo, forward] = useState<Mark[][]>([]),
    [tool, pickTool] = useState("Arrow"),
    [label, write] = useState("Entry"),
    [ink, color] = useState("#fbbf24"),
    [visible, toggle] = useState(true),
    [intel, plot] = useState(true),
    [alpha, intensity] = useState(0.85),
    [message, status] = useState(""),
    [slot, choose] = useState("Plan A");
  const [step, seek] = useState<number | null>(null),
    [running, play] = useState(false),
    [speed, tempo] = useState(1);
  const index = step === null ? null : Math.min(step, strokes.length - 1);
  const scene = index === null ? undefined : strokes[index];
  function jump(i: number | null) {
    play(false);
    seek(i);
  }
  useEffect(() => {
    if (!running || index === null || !scene) return;
    const timer = setTimeout(
      () => {
        if (index + 1 >= strokes.length) play(false);
        else seek(index + 1);
      },
      (1000 * (scene.seconds || 3)) / speed,
    );
    return () => clearTimeout(timer);
  }, [running, index, scene, speed, strokes.length]);
  const cal = useMemo(() => calibration(game), [game]);
  const [unit, unitSet] = useState(registry[0].name);
  const [power, powerSet] = useState("");
  const powers = agent(unit)?.abilities.filter((a) => a.icon) ?? [];
  const selectedPower = power || powers[0]?.name || "";
  const moving = useRef(-1);
  const name = "stratos-ink:" + game.map + ":" + w.f.team + ":" + slot;
  function edit(next: Mark[]) {
    back((prev) => [...prev.slice(-39), strokes]);
    forward([]);
    setStrokes(next);
    status("Unsaved changes");
  }
  function persist(save: boolean) {
    try {
      if (save) {
        workspaceStorage().setItem(
          name,
          JSON.stringify({
            frame: cal.url || "scatter",
            transform: reference(game.map)?.transform,
            strokes,
          }),
        );
        status("Board saved locally");
      } else {
        const raw = workspaceStorage().getItem(name);
        if (!raw) {
          status("No board in this slot");
          return;
        }
        const stored = JSON.parse(raw);
        const old = Array.isArray(stored);
        const marks: Mark[] = old ? stored : stored.strokes;
        const convert = old
          ? reference(game.map)?.legacyScatter
          : stored.frame === "scatter";
        if (
          !old &&
          !convert &&
          (stored.frame !== cal.url ||
            (stored.transform &&
              JSON.stringify(stored.transform) !==
                JSON.stringify(reference(game.map)?.transform)))
        ) {
          status("Board requires its original calibration");
          return;
        }
        edit(
          convert && cal.url
            ? marks.map((m) => ({
                ...m,
                path: m.path.map(([u, v]) =>
                  cal.project(...scatter(game.bounds).inverse(u, v)),
                ),
              }))
            : marks,
        );
        toggle(true);
        status("Board restored");
      }
    } catch {
      status("Board storage unavailable");
    }
  }
  const [heat, setHeat] = useState(!players),
    [aim, setAim] = useState(false);
  const [zoom, setZoom] = useState(1),
    [pan, setPan] = useState<XY>([0, 0]);
  const [size, setSize] = useState<XY>([600, 380]);
  const [hover, setHover] = useState<{ x: number; y: number; p: Point }>();
  const [full, setFull] = useState(false),
    [failed, setFailed] = useState(false);
  const drag = useRef<{ x: number; y: number; pan: XY } | null>(null);
  const [width, height] = size;
  const scale = Math.min(Math.max(1, height - 54), width * 0.98) * zoom,
    left = (width - scale) / 2 + pan[0],
    top = (height - scale) / 2 + pan[1];

  const located = useMemo(
    () =>
      points
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
        .map((p) => ({ p, pos: cal.project(p.x!, p.y!) })),
    [points, cal],
  );
  const dots = useMemo(() => located.filter((d) => inFrame(d.pos)), [located]);
  const missing = points.length - located.length,
    outside = located.length - dots.length;
  const [opacity, setOpacity] = useState(1);
  const overlay = useMemo(
    () => (heat ? density(dots.map((d) => d.pos)) : null),
    [dots, heat],
  );
  useEffect(() => {
    const resize = new ResizeObserver(([e]) =>
      setSize([e.contentRect.width, e.contentRect.height]),
    );
    resize.observe(ref.current!);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  useEffect(() => {
    let disposed = false;
    const icons = new Map<string, HTMLImageElement>();
    const render = (plan?: HTMLCanvasElement) => {
      if (disposed || !ref.current) return;
      const canvas = ref.current,
        ctx = canvas.getContext("2d")!,
        ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.scale(ratio, ratio);
      ctx.translate(left, top);
      canvas.dataset.plan = plan ? cal.url : "coordinates";
      if (plan) {
        ctx.globalAlpha = opacity;
        ctx.drawImage(plan, 0, 0, scale, scale);
        ctx.globalAlpha = 1;
      }
      if (overlay && intel) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(overlay, 0, 0, scale, scale);
        ctx.globalAlpha = 1;
      }
      const bins = new Set<string>();
      if (intel && (!heat || aim))
        for (const { p, pos } of dots) {
          const x = pos[0] * scale,
            y = pos[1] * scale;
          const key = Math.floor(x / 6) + ":" + Math.floor(y / 6) + p.team;
          if (!players && !aim && bins.has(key)) continue;
          bins.add(key);
          const col = p.team === w.f.team ? "#42c9ff" : "#fb7185";
          ctx.fillStyle = col;
          ctx.strokeStyle = "#0e1c28";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(x, y, players ? 6 : 3.8, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
          if (
            aim &&
            p.dx != null &&
            p.dy != null &&
            Math.hypot(p.dx, p.dy) > 0
          ) {
            const [u, v] = cal.project(p.x! + p.dx * 640, p.y! + p.dy * 640);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.atan2(v * scale - y, u * scale - x));
            ctx.strokeStyle = col;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(22, 0);
            ctx.lineTo(17, 4);
            ctx.moveTo(22, 0);
            ctx.lineTo(17, -4);
            ctx.stroke();
            ctx.restore();
          }
          if (players) {
            ctx.font = "bold 11px Inter Variable";
            ctx.strokeStyle = "#080d16";
            ctx.lineWidth = 3;
            ctx.strokeText(w.names[p.actor] || "", x + 7, y - 4);
            ctx.fillText(w.names[p.actor] || "", x + 7, y - 4);
          }
        }
      for (const [site, pt] of Object.entries(cal.sites)) {
        const [a, b] = cal.project(pt[0], pt[1]);
        ctx.fillStyle = "#101d30df";
        ctx.strokeStyle = "#bed7ec";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(a * scale - 10, b * scale - 11, 20, 22, 4);
        ctx.fill();
        ctx.stroke();
        ctx.font = "bold 13px Inter Variable";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff";
        ctx.fillText(site, a * scale, b * scale + 5);
      }
      if (visible)
        renderInk(
          ctx,
          index === null ? strokes : strokes.slice(0, index + 1),
          scale,
          icons,
        );
    };
    const canvas = ref.current!;
    canvas.dataset.plan = "loading";
    const frame = requestAnimationFrame(async () => {
      const labels = new Set(
        strokes
          .filter((m) => m.tool === "Agent" || m.tool === "Ability")
          .map((m) => m.label),
      );
      await Promise.allSettled(
        [...labels].map(async (label) => {
          const img = await token(label);
          if (img) icons.set(label, img);
        }),
      );
      if (disposed) return;
      if (cal.art && !failed)
        getPlan(cal.url, cal.digest)
          .then((plan) => {
            if (!disposed) {
              setFailed(false);
              render(plan);
            }
          })
          .catch(() => {
            if (!disposed) {
              setFailed(true);
              render();
            }
          });
      else render();
    });
    return () => {
      cancelAnimationFrame(frame);
      disposed = true;
    };
  }, [
    width,
    height,
    left,
    top,
    scale,
    heat,
    aim,
    cal,
    game.map,
    dots,
    overlay,
    players,
    w.f.team,
    w.names,
    strokes,
    index,
    visible,
    intel,
    alpha,
    opacity,
    failed,
  ]);
  function pointer(e: React.PointerEvent<HTMLCanvasElement>): XY {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }
  function nearest(x: number, y: number) {
    let result: Point | undefined,
      dist = 20;
    for (const { p, pos } of dots) {
      const d = Math.hypot(pos[0] * scale + left - x, pos[1] * scale + top - y);
      if (d < dist) {
        result = p;
        dist = d;
      }
    }
    return result;
  }
  function reset() {
    setPan([0, 0]);
    setZoom(1);
  }
  const owner = hover
    ? w.c.games
        .find((g) => g.gid === hover.p.rid.split(".")[0])
        ?.roster.find((p) => p.pid === hover.p.actor)?.agent
    : undefined;
  const maps = distinct(w.games.map((g) => g.map));
  return (
    <div
      ref={container}
      className={
        "panel board " +
        (full ? "full " : "") +
        (detail ? "tall " : "") +
        (compact ? "compact" : "")
      }
    >
      <header>
        <h2>{heading}</h2>
        <div className="push tools">
          {!players && !compact && !lockMap && (
            <Select
              name="Displayed map"
              icon={<MapIcon size={15} />}
              value={game.map}
              options={maps}
              change={w.focus}
            />
          )}
          {!players && !compact && (
            <div className="segments">
              <button
                title="Density"
                aria-pressed={heat}
                onClick={() => setHeat(true)}
              >
                <Flame size={15} />
                Heatmap
              </button>
              <button aria-pressed={!heat} onClick={() => setHeat(false)}>
                <Crosshair size={15} />
                Points
              </button>
            </div>
          )}
          <button
            title={full ? "Exit full screen" : "Full screen"}
            onClick={() => setFull(!full)}
          >
            {full ? <X /> : <Expand />}
          </button>
        </div>
      </header>
      {draw && strokes.length > 0 && (
        <div className="pad stack">
          <div className="flex">
            <b>Hypothetical · {slot}</b>
            {index === null ? (
              <button
                className="btn"
                onClick={() => {
                  toggle(true);
                  jump(0);
                }}
              >
                Rehearse plan
              </button>
            ) : (
              <>
                <button className="btn" onClick={() => jump(0)}>
                  Restart plan
                </button>
                <button
                  className="btn"
                  disabled={!index}
                  onClick={() => jump(index - 1)}
                >
                  Previous cue
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    if (!running && index === strokes.length - 1) seek(0);
                    play(!running);
                  }}
                >
                  {running ? "Pause plan" : "Play plan"}
                </button>
                <button
                  className="btn"
                  disabled={index + 1 >= strokes.length}
                  onClick={() => jump(index + 1)}
                >
                  Next cue
                </button>
                <button className="btn" onClick={() => jump(null)}>
                  Edit board
                </button>
              </>
            )}
          </div>
          {index !== null && scene && (
            <>
              <div className="flex">
                <b>
                  Cue {index + 1}/{strokes.length} · {scene.tool}
                </b>
                <input
                  type="range"
                  aria-label="Scenario timeline"
                  min={0}
                  max={strokes.length - 1}
                  value={index}
                  onChange={(e) => jump(+e.target.value)}
                />
                <select
                  aria-label="Scenario speed"
                  value={speed}
                  onChange={(e) => tempo(+e.target.value)}
                >
                  {[0.5, 1, 2, 4].map((x) => (
                    <option value={x} key={x}>
                      {x}×
                    </option>
                  ))}
                </select>
                <label>
                  Hold{" "}
                  <select
                    aria-label="Cue duration"
                    disabled={running}
                    value={scene.seconds || 3}
                    onChange={(e) =>
                      edit(
                        strokes.map((m, i) =>
                          i === index ? { ...m, seconds: +e.target.value } : m,
                        ),
                      )
                    }
                  >
                    {[1, 2, 3, 5, 10, 15, 30].map((x) => (
                      <option value={x} key={x}>
                        {x}s
                      </option>
                    ))}
                  </select>
                </label>
                <input
                  disabled={running}
                  aria-label="Cue instruction"
                  value={scene.cue ?? ""}
                  placeholder="Call or instruction"
                  onChange={(e) =>
                    edit(
                      strokes.map((m, i) =>
                        i === index ? { ...m, cue: e.target.value } : m,
                      ),
                    )
                  }
                />
                <button className="btn" onClick={() => persist(true)}>
                  Save scenario
                </button>
              </div>
              <small>
                {intel ? "Historical evidence overlay on" : "Evidence hidden"} ·
                Coach timing only · {message}
              </small>
            </>
          )}
        </div>
      )}
      <div className="surface">
        <canvas
          aria-label={title(game.map) + " tactical map"}
          ref={ref}
          style={{ cursor: draw ? "crosshair" : hover ? "pointer" : "grab" }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const [x, y] = pointer(e);
            drag.current = { x, y, pan };
            if (draw && visible && index === null) {
              const pt: XY = [(x - left) / scale, (y - top) / scale];
              if (tool === "Move" || tool === "Delete") {
                const idx = strokes.findLastIndex((m) =>
                  m.path.some(
                    ([a, b]) => Math.hypot(a - pt[0], b - pt[1]) * scale < 24,
                  ),
                );
                if (idx < 0) {
                  status("Select an endpoint or text center");
                  return;
                }
                if (tool === "Delete")
                  edit(strokes.filter((_, i) => i !== idx));
                else {
                  moving.current = idx;
                  edit(strokes);
                }
              } else
                edit([
                  ...strokes,
                  {
                    tool,
                    color: ink,
                    label:
                      tool === "Agent"
                        ? unit
                        : tool === "Ability"
                          ? selectedPower
                          : tool === "Step"
                            ? String(
                                1 +
                                  strokes.filter((m) => m.tool === "Step")
                                    .length,
                              )
                            : label,
                    path: [pt],
                  },
                ]);
            }
          }}
          onPointerMove={(e) => {
            const [x, y] = pointer(e);
            const d = drag.current;
            if (d) {
              setHover(undefined);
              if (draw && visible && index === null) {
                const pt: XY = [(x - left) / scale, (y - top) / scale];
                const idx = moving.current;
                if (tool === "Move" && idx >= 0) {
                  const dx = (x - d.x) / scale,
                    dy = (y - d.y) / scale;
                  d.x = x;
                  d.y = y;
                  setStrokes((s) =>
                    s.map((m, i) => (idx === i ? translate(m, dx, dy) : m)),
                  );
                } else if (
                  ![
                    "Move",
                    "Delete",
                    "Text",
                    "Step",
                    "Agent",
                    "Ability",
                  ].includes(tool)
                )
                  setStrokes((s) =>
                    s.map((m, i) =>
                      i === s.length - 1
                        ? {
                            ...m,
                            path:
                              tool === "Pen"
                                ? [...m.path, pt]
                                : [m.path[0], pt],
                          }
                        : m,
                    ),
                  );
              } else setPan([d.pan[0] + x - d.x, d.pan[1] + y - d.y]);
              return;
            }
            const p = intel && !draw ? nearest(x, y) : undefined;
            setHover(p ? { x, y, p } : undefined);
          }}
          onPointerLeave={() => setHover(undefined)}
          onPointerCancel={() => {
            moving.current = -1;
            drag.current = null;
          }}
          onPointerUp={(e) => {
            const [x, y] = pointer(e),
              d = drag.current;
            moving.current = -1;
            drag.current = null;
            if (!players && d && !draw && Math.hypot(d.x - x, d.y - y) < 5) {
              const p = intel && !draw ? nearest(x, y) : undefined;
              if (p) {
                setFull(false);
                w.play(p.rid);
              }
            }
          }}
        />
        {draw && index === null && (
          <div className="inkbox">
            <small>
              Coach annotations · {title(game.map)} · {w.team} · {message}
            </small>
            <select
              aria-label="Drawing tool"
              value={tool}
              onChange={(e) => pickTool(e.target.value)}
            >
              {[
                "Arrow",
                "Line",
                "Circle",
                "Zone",
                "Text",
                "Step",
                "Pen",
                "Agent",
                "Ability",
                "Move",
                "Delete",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {(tool === "Agent" || tool === "Ability") && (
              <>
                <Agent name={unit} />
                <select
                  aria-label="Token agent"
                  value={unit}
                  onChange={(e) => {
                    unitSet(e.target.value);
                    powerSet("");
                  }}
                >
                  {registry.map((a) => (
                    <option key={a.id}>{a.name}</option>
                  ))}
                </select>
              </>
            )}
            {tool === "Ability" && (
              <select
                aria-label="Token ability"
                value={selectedPower}
                onChange={(e) => powerSet(e.target.value)}
              >
                {powers.map((a) => (
                  <option key={a.name}>{a.name}</option>
                ))}
              </select>
            )}
            <select
              aria-label="Ink color"
              value={ink}
              onChange={(e) => color(e.target.value)}
            >
              <option value="#fbbf24">Gold</option>
              <option value="#60a5fa">Blue</option>
              <option value="#fb7185">Rose</option>
              <option value="#ffffff">White</option>
            </select>
            {tool === "Text" && (
              <input
                aria-label="Drawing label"
                value={label}
                maxLength={48}
                onChange={(e) => write(e.target.value)}
              />
            )}
            <button
              disabled={!redo.length}
              onClick={() => {
                back([...undo, strokes]);
                setStrokes(redo.at(-1)!);
                forward(redo.slice(0, -1));
                status("Unsaved changes");
              }}
            >
              Redo
            </button>
            <button
              onClick={() => {
                if (confirm("Clear these annotations?")) edit([]);
              }}
            >
              Clear
            </button>
            <button aria-pressed={visible} onClick={() => toggle(!visible)}>
              Ink
            </button>
            <button aria-pressed={intel} onClick={() => plot(!intel)}>
              Evidence
            </button>
            {heat && (
              <input
                aria-label="Heat intensity"
                type="range"
                min=".1"
                max="1"
                step=".05"
                value={alpha}
                onChange={(e) => intensity(+e.target.value)}
              />
            )}
            <select
              aria-label="Board slot"
              value={slot}
              onChange={(e) => {
                choose(e.target.value);
                status("Load or save this slot");
              }}
            >
              <option>Plan A</option>
              <option>Plan B</option>
              <option>Plan C</option>
            </select>
            <button onClick={() => persist(true)}>Save board</button>
            <button onClick={() => persist(false)}>Load board</button>
          </div>
        )}
        <div
          className="corner"
          style={{
            top: 5,
            left: 8,
            right: 8,
            lineHeight: "14px",
            flexWrap: "wrap",
            gap: 3,
          }}
        >
          {visible && strokes.length > 0
            ? "Coach annotations · Hypothetical · "
            : ""}
          {failed ? "Artwork failed · coordinates only" : cal.status}
          {outside > 0 && " · " + outside + " outside"}
          {missing > 0 && " · " + missing + " missing"}
          {!cal.art || failed
            ? " · World coordinates"
            : players
              ? " · Event observations"
              : " · " +
                dots.length.toLocaleString() +
                " " +
                (heading.includes("Utility") || points[0]?.kind === cast
                  ? "cast origins"
                  : "observations")}
        </div>
        {!dots.length && (
          <div className="no-points">
            {!points.length
              ? "No observations in selection"
              : outside
                ? "No observations in frame"
                : "Coordinates unavailable"}
          </div>
        )}
        <div className="zoom">
          {failed && (
            <button title="Retry artwork" onClick={() => setFailed(false)}>
              <RotateCcw />
            </button>
          )}
          {cal.art && full && (
            <input
              aria-label="Map opacity"
              title="Map opacity"
              style={{
                width: 26,
                height: 66,
                writingMode: "vertical-lr",
                direction: "rtl",
              }}
              type="range"
              min=".25"
              max="1"
              step=".05"
              value={opacity}
              onChange={(e) => setOpacity(+e.target.value)}
            />
          )}
          <button
            title="Zoom in"
            onClick={() => setZoom(Math.min(5, zoom * 1.3))}
          >
            <Plus />
          </button>
          <button
            title="Zoom out"
            onClick={() => setZoom(Math.max(0.65, zoom / 1.3))}
          >
            <Minus />
          </button>
          <button title="Reset view" onClick={reset}>
            <RotateCcw />
          </button>
          {(detail || full) && (
            <>
              <button
                title="Draw"
                aria-pressed={draw}
                onClick={() => {
                  jump(null);
                  setDraw(!draw);
                }}
              >
                <Pencil />
              </button>
              <button
                title="Undo drawing"
                disabled={index !== null || !undo.length}
                onClick={() => {
                  forward([...redo, strokes]);
                  setStrokes(undo.at(-1)!);
                  back(undo.slice(0, -1));
                  status("Unsaved changes");
                }}
              >
                <Undo2 />
              </button>
              {!players && (
                <button
                  title="Aim direction"
                  aria-pressed={aim}
                  onClick={() => setAim(!aim)}
                >
                  <Navigation />
                </button>
              )}
              <button
                title="Export PNG"
                onClick={() => {
                  const c = document.createElement("canvas"),
                    src = ref.current!;
                  if (src.dataset.plan === "loading") {
                    status("Map still loading. Retry export.");
                    return;
                  }
                  c.width = src.width;
                  c.height = src.height;
                  const ctx = c.getContext("2d")!;
                  ctx.fillStyle = "#0a1421";
                  ctx.fillRect(0, 0, c.width, c.height);
                  ctx.drawImage(src, 0, 0);
                  ctx.fillStyle = "white";
                  ctx.font = "14px sans-serif";
                  ctx.fillText(
                    w.team +
                      " · " +
                      title(game.map) +
                      " · " +
                      heading +
                      " · " +
                      (failed ? "Coordinates only" : cal.status) +
                      (visible && strokes.length ? " · Coach annotations" : ""),
                    16,
                    24,
                  );
                  const link = document.createElement("a");
                  link.download = "STRATOS-" + game.map + ".png";
                  link.href = c.toDataURL();
                  link.click();
                }}
              >
                <Download />
              </button>
            </>
          )}
        </div>
        {hover && (
          <div
            className="tip"
            style={{
              left: Math.max(5, Math.min(width - 220, hover.x + 12)),
              top: Math.max(8, hover.y - 62),
            }}
          >
            <b>
              {w.names[hover.p.actor]} ·{" "}
              {owner && (
                <>
                  <Agent name={owner} size={20} />
                  {agentName(owner)}{" "}
                </>
              )}
              {hover.p.kind === cast ? (
                <>
                  <Skill target={hover.p.target} owner={owner} />
                  {skillName(hover.p.target, owner)}
                </>
              ) : (
                title(hover.p.weapon || hover.p.target)
              )}
            </b>
            <br />R{hover.p.rid.split(".")[1]} · {splitTime(hover.p.sec)} ·{" "}
            {hover.p.quality === "ok" ? "Interpolated" : "Recorded"}
          </div>
        )}
        {heat && (
          <div className="legend">
            Low <i /> High
          </div>
        )}
      </div>
    </div>
  );
}
