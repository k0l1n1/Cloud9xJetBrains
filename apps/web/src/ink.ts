import type { XY } from "./coords";
export type Mark = {
  seconds?: number;
  cue?: string;
  tool: string;
  color: string;
  label: string;
  path: XY[];
};
export function translate(mark: Mark, dx: number, dy: number): Mark {
  return { ...mark, path: mark.path.map(([x, y]) => [x + dx, y + dy]) };
}
export function renderInk(
  ctx: CanvasRenderingContext2D,
  marks: Mark[],
  s: number,
  icons: Map<string, HTMLImageElement>,
) {
  ctx.save();
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.textAlign = "center";
  ctx.font = "bold 15px Inter Variable";
  for (const { path, tool, color, label } of marks) {
    const [a, b] = path[0],
      [x, y] = path.at(-1)!;
    const u = a * s,
      v = b * s,
      l = x * s,
      t = y * s;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    if (tool === "Agent" || tool === "Ability") {
      const img = icons.get(label);
      ctx.beginPath();
      ctx.arc(u, v, 16, 0, Math.PI * 2);
      ctx.fillStyle = "#18181d";
      ctx.fill();
      ctx.stroke();
      if (img) ctx.drawImage(img, u - 12, v - 12, 24, 24);
      else {
        ctx.fillStyle = color;
        ctx.fillText(label.slice(0, 2), u, v + 5);
      }
      continue;
    }
    if (tool === "Text" || tool === "Step") {
      if (tool === "Step") {
        ctx.arc(u, v, 14, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = "#111";
      } else {
        ctx.strokeStyle = "#101010";
        ctx.strokeText(label, u, v + 5);
      }
      ctx.fillText(label, u, v + 5);
      continue;
    }
    if (tool === "Zone") {
      ctx.rect(u, v, l - u, t - v);
      ctx.globalAlpha = 0.2;
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (tool === "Circle") {
      ctx.arc(u, v, Math.hypot(l - u, t - v), 0, Math.PI * 2);
    } else {
      ctx.moveTo(u, v);
      if (tool === "Pen")
        for (const [px, py] of path) ctx.lineTo(px * s, py * s);
      else ctx.lineTo(l, t);
      if (tool === "Arrow") {
        const theta = Math.atan2(t - v, l - u);
        for (const d of [-0.5, 0.5]) {
          ctx.moveTo(l, t);
          ctx.lineTo(
            l - 14 * Math.cos(theta + d),
            t - 14 * Math.sin(theta + d),
          );
        }
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}
