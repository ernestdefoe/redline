import { labelBox } from "./render";
import { normalize, type Mark, type Rect } from "./scene";

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** How far a mark being drawn has been dragged out, to drop accidental clicks. */
export function sizeOf(mark: Mark): [number, number] {
  if (mark.kind === "arrow") return [mark.x2 - mark.x1, mark.y2 - mark.y1];
  if ("w" in mark) return [mark.w, mark.h];
  return [0, 0];
}

export function moveMark(mark: Mark, dx: number, dy: number): Mark {
  switch (mark.kind) {
    case "arrow":
      return { ...mark, x1: mark.x1 + dx, y1: mark.y1 + dy, x2: mark.x2 + dx, y2: mark.y2 + dy };
    case "pen":
      return { ...mark, points: mark.points.map((v, i) => v + (i % 2 === 0 ? dx : dy)) };
    default:
      return { ...mark, x: mark.x + dx, y: mark.y + dy };
  }
}

/** A corner (0 top left, 1 top right, 2 bottom left, 3 bottom right) or an arrow end, dragged to x, y. */
export function resizeMark(mark: Mark, handle: number, x: number, y: number): Mark {
  if (mark.kind === "arrow") return handle === 0 ? { ...mark, x1: x, y1: y } : { ...mark, x2: x, y2: y };
  if (!("w" in mark)) return mark;
  const r = normalize(mark);
  const left = handle % 2 === 0 ? x : r.x;
  const right = handle % 2 === 0 ? r.x + r.w : x;
  const top = handle < 2 ? y : r.y;
  const bottom = handle < 2 ? r.y + r.h : y;
  return { ...mark, ...normalize({ x: left, y: top, w: right - left, h: bottom - top }) };
}

/** The box a mark covers. `measure` sizes a label's text. */
export function bounds(mark: Mark, measure: CanvasRenderingContext2D): Rect {
  switch (mark.kind) {
    case "arrow":
      return normalize({ x: mark.x1, y: mark.y1, w: mark.x2 - mark.x1, h: mark.y2 - mark.y1 });
    case "pen": {
      const xs = mark.points.filter((_, i) => i % 2 === 0);
      const ys = mark.points.filter((_, i) => i % 2 === 1);
      const pad = mark.width * (mark.highlighter ? 1.5 : 0.5);
      const x = Math.min(...xs) - pad;
      const y = Math.min(...ys) - pad;
      return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
    }
    case "step":
      return { x: mark.x - mark.size / 2, y: mark.y - mark.size / 2, w: mark.size, h: mark.size };
    case "label":
      return labelBox(measure, mark);
    default:
      return normalize(mark);
  }
}

/** The topmost mark under a point, with `slack` for thin lines and fingers. */
export function hit(
  marks: Mark[],
  x: number,
  y: number,
  slack: number,
  measure: CanvasRenderingContext2D,
): Mark | null {
  for (let i = marks.length - 1; i >= 0; i--) {
    const mark = marks[i];
    if (mark.kind === "arrow") {
      const dx = mark.x2 - mark.x1;
      const dy = mark.y2 - mark.y1;
      const k = clamp(((x - mark.x1) * dx + (y - mark.y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(x - (mark.x1 + k * dx), y - (mark.y1 + k * dy)) <= mark.width + slack) return mark;
      continue;
    }
    const b = bounds(mark, measure);
    if (x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack) return mark;
  }
  return null;
}

/** The points a mark (or the crop) can be dragged by: corners, or an arrow's two ends. */
export function handlePoints(target: Mark | Rect | null): number[] {
  if (!target) return [];
  if ("kind" in target && target.kind === "arrow") return [target.x1, target.y1, target.x2, target.y2];
  if ("kind" in target && !(target.kind === "frame" || target.kind === "cover" || target.kind === "blur")) return [];
  const r = normalize(target as Rect);
  return [r.x, r.y, r.x + r.w, r.y, r.x, r.y + r.h, r.x + r.w, r.y + r.h];
}

/** Which of those points is within `reach` of x, y; -1 for none. */
export function handleAt(points: number[], x: number, y: number, reach: number): number {
  for (let i = 0; i < points.length; i += 2) if (Math.hypot(x - points[i], y - points[i + 1]) <= reach) return i / 2;
  return -1;
}
