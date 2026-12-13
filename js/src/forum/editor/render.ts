import type { Dash, Mark, Rect, Scene } from "./scene";

export type Surface = HTMLCanvasElement;
type Ctx = CanvasRenderingContext2D;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function surface(w: number, h: number): Surface {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

function context(canvas: Surface): Ctx {
  // willReadFrequently: blur and pixelate read pixels back on every redraw.
  return canvas.getContext("2d", { willReadFrequently: true })!;
}

/** The source turned and mirrored as the scene says, at full size. */
export function baseOf(source: CanvasImageSource & { width: number; height: number }, scene: Scene): Surface {
  const quarter = scene.rotation === 90 || scene.rotation === 270;
  const w = quarter ? source.height : source.width;
  const h = quarter ? source.width : source.height;
  const out = surface(w, h);
  const ctx = context(out);

  if (scene.flip) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  if (scene.rotation === 90) ctx.translate(w, 0);
  if (scene.rotation === 180) ctx.translate(w, h);
  if (scene.rotation === 270) ctx.translate(0, h);
  ctx.rotate((scene.rotation * Math.PI) / 180);
  ctx.drawImage(source, 0, 0);

  return out;
}

function dash(ctx: Ctx, style: Dash, width: number): void {
  ctx.setLineDash(style === "dashed" ? [width * 3, width * 2] : style === "dotted" ? [0.01, width * 2] : []);
}

/** Black or white, whichever reads on `hex`. */
export function inkOn(hex: string): string {
  const v = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#111318" : "#ffffff";
}

function clip(rect: Rect, w: number, h: number): Rect | null {
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const r = Math.min(w, Math.ceil(rect.x + rect.w));
  const b = Math.min(h, Math.ceil(rect.y + rect.h));
  return r > x && b > y ? { x, y, w: r - x, h: b - y } : null;
}

/** Three box passes each way (close to a Gaussian), then grain so a blur can't be undone cleanly. */
function blurPixels(data: ImageData, radius: number): void {
  const { width: w, height: h } = data;
  const px = data.data;
  const tmp = new Uint8ClampedArray(px.length);

  const pass = (src: Uint8ClampedArray, dst: Uint8ClampedArray, horizontal: boolean) => {
    const lines = horizontal ? h : w;
    const length = horizontal ? w : h;
    const step = horizontal ? 4 : w * 4;

    for (let line = 0; line < lines; line++) {
      const base = horizontal ? line * w * 4 : line * 4;
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += src[base + Math.min(length - 1, Math.max(0, i)) * step + c];
        for (let i = 0; i < length; i++) {
          dst[base + i * step + c] = sum / (radius * 2 + 1);
          const out = Math.max(0, i - radius);
          const into = Math.min(length - 1, i + radius + 1);
          sum += src[base + into * step + c] - src[base + out * step + c];
        }
      }
    }
  };

  for (let i = 0; i < 3; i++) {
    pass(px, tmp, true);
    pass(tmp, px, false);
  }

  for (let i = 0; i < px.length; i += 4) {
    const grain = (Math.random() - 0.5) * 24;
    px[i] += grain;
    px[i + 1] += grain;
    px[i + 2] += grain;
  }
}

/** Every block of the area painted with its own average colour. */
function pixelatePixels(data: ImageData, block: number): void {
  const { width: w, height: h } = data;
  for (let by = 0; by < h; by += block) {
    for (let bx = 0; bx < w; bx += block) fillBlock(data, bx, by, Math.min(w, bx + block), Math.min(h, by + block));
  }
}

function fillBlock(data: ImageData, x0: number, y0: number, x1: number, y1: number): void {
  const px = data.data;
  const sum = [0, 0, 0, 0];
  const at = (x: number, y: number) => (y * data.width + x) * 4;
  const each = (visit: (i: number) => void) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) visit(at(x, y));
  };

  each((i) => {
    sum.forEach((_, c) => (sum[c] += px[i + c]));
  });
  const n = (x1 - x0) * (y1 - y0);
  each((i) => {
    sum.forEach((total, c) => (px[i + c] = total / n));
  });
}

function arrowHead(ctx: Ctx, fromX: number, fromY: number, x: number, y: number, size: number): void {
  const angle = Math.atan2(y - fromY, x - fromX);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - 0.45), y - size * Math.sin(angle - 0.45));
  ctx.lineTo(x - size * Math.cos(angle + 0.45), y - size * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** A label's box, for drawing and for hit-testing. */
export function labelBox(ctx: Ctx, mark: Extract<Mark, { kind: "label" }>): Rect {
  ctx.font = `600 ${mark.size}px ${FONT}`;
  const pad = mark.background === "none" ? 0 : mark.size * 0.45;
  const w = ctx.measureText(mark.text || " ").width + pad * 2;
  const h = mark.size * 1.35 + pad;
  return { x: mark.x, y: mark.y, w, h };
}

type Of<K extends Mark["kind"]> = Extract<Mark, { kind: K }>;

function drawCover(ctx: Ctx, mark: Of<"cover">): void {
  ctx.fillStyle = mark.color;
  ctx.fillRect(mark.x, mark.y, mark.w, mark.h);
}

/** Reads the pixels already under it (the picture and earlier marks) and writes them back blurred. */
function drawBlur(ctx: Ctx, mark: Of<"blur">): void {
  const area = clip(mark, ctx.canvas.width, ctx.canvas.height);
  if (!area) return;
  const data = ctx.getImageData(area.x, area.y, area.w, area.h);
  if (mark.pixelate) pixelatePixels(data, Math.max(4, Math.round(mark.strength * 1.6)));
  else blurPixels(data, Math.max(2, Math.round(mark.strength)));
  ctx.putImageData(data, area.x, area.y);
}

function drawFrame(ctx: Ctx, mark: Of<"frame">): void {
  if (mark.filled) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = mark.color;
    ctx.fillRect(mark.x, mark.y, mark.w, mark.h);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = mark.color;
  ctx.lineWidth = mark.width;
  dash(ctx, mark.dash, mark.width);
  roundRect(ctx, mark.x, mark.y, mark.w, mark.h, mark.width);
  ctx.stroke();
}

function drawArrow(ctx: Ctx, mark: Of<"arrow">): void {
  const head = mark.width * 3.5 + 6;
  const angle = Math.atan2(mark.y2 - mark.y1, mark.x2 - mark.x1);
  // The line stops short of a head so its round cap doesn't poke out of the point.
  const inset = (end: boolean) => (mark.heads === "both" || (end && mark.heads === "end") ? head * 0.7 : 0);
  ctx.strokeStyle = ctx.fillStyle = mark.color;
  ctx.lineWidth = mark.width;
  dash(ctx, mark.dash, mark.width);
  ctx.beginPath();
  ctx.moveTo(mark.x1 + Math.cos(angle) * inset(false), mark.y1 + Math.sin(angle) * inset(false));
  ctx.lineTo(mark.x2 - Math.cos(angle) * inset(true), mark.y2 - Math.sin(angle) * inset(true));
  ctx.stroke();
  ctx.setLineDash([]);
  if (mark.heads !== "none") arrowHead(ctx, mark.x1, mark.y1, mark.x2, mark.y2, head);
  if (mark.heads === "both") arrowHead(ctx, mark.x2, mark.y2, mark.x1, mark.y1, head);
}

/** A smooth line through the points (midpoint quadratic curves). */
function drawPen(ctx: Ctx, mark: Of<"pen">): void {
  const p = mark.points;
  if (p.length < 2) return;
  ctx.strokeStyle = mark.color;
  ctx.lineWidth = mark.highlighter ? mark.width * 3 : mark.width;
  if (mark.highlighter) {
    ctx.globalAlpha = 0.4;
    ctx.lineCap = "square";
    ctx.globalCompositeOperation = "multiply";
  }
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length - 2; i += 2)
    ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  ctx.lineTo(p[p.length - 2], p[p.length - 1]);
  ctx.stroke();
}

function drawStep(ctx: Ctx, mark: Of<"step">): void {
  const r = mark.size / 2;
  ctx.fillStyle = mark.color;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(2, mark.size / 12);
  if (mark.square) roundRect(ctx, mark.x - r, mark.y - r, mark.size, mark.size, mark.size / 5);
  else {
    ctx.beginPath();
    ctx.arc(mark.x, mark.y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = inkOn(mark.color);
  ctx.font = `700 ${Math.round(mark.size * (mark.n > 9 ? 0.46 : 0.56))}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(mark.n), mark.x, mark.y + mark.size * 0.03);
}

function drawLabel(ctx: Ctx, mark: Of<"label">): void {
  const box = labelBox(ctx, mark);
  const pad = mark.background === "none" ? 0 : mark.size * 0.45;
  if (mark.background !== "none") {
    roundRect(ctx, box.x, box.y, box.w, box.h, mark.size * 0.3);
    ctx.fillStyle = ctx.strokeStyle = mark.color;
    ctx.lineWidth = Math.max(2, mark.size / 10);
    if (mark.background === "filled") ctx.fill();
    else ctx.stroke();
  }
  ctx.textBaseline = "middle";
  ctx.fillStyle = mark.background === "filled" ? inkOn(mark.color) : mark.color;
  if (mark.background === "none") {
    // No box: an outline in the opposite ink keeps the text readable on any picture.
    ctx.strokeStyle = inkOn(mark.color);
    ctx.lineWidth = Math.max(2, mark.size / 8);
    ctx.strokeText(mark.text, box.x + pad, box.y + box.h / 2);
  }
  ctx.fillText(mark.text, box.x + pad, box.y + box.h / 2);
}

const DRAW: { [K in Mark["kind"]]: (ctx: Ctx, mark: Of<K>) => void } = {
  cover: drawCover,
  blur: drawBlur,
  frame: drawFrame,
  arrow: drawArrow,
  pen: drawPen,
  step: drawStep,
  label: drawLabel,
};

export function drawMark(ctx: Ctx, mark: Mark): void {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  (DRAW[mark.kind] as (ctx: Ctx, mark: Mark) => void)(ctx, mark);
  ctx.restore();
}

/** The base with every mark, in order: a blur covers what was drawn before it. */
export function compose(base: Surface, marks: Mark[], into?: Surface): Surface {
  const out = into ?? surface(base.width, base.height);
  if (out.width !== base.width || out.height !== base.height) {
    out.width = base.width;
    out.height = base.height;
  }
  const ctx = context(out);
  ctx.clearRect(0, 0, out.width, out.height);
  ctx.drawImage(base, 0, 0);
  for (const mark of marks) drawMark(ctx, mark);
  return out;
}

/**
 * The finished picture: cropped, then given its border, corners, opacity and background. One
 * flat bitmap: nothing under a cover or a blur survives in it.
 */
export function flatten(base: Surface, scene: Scene, opaque: boolean): Surface {
  const composed = compose(base, scene.marks);
  const crop = (scene.crop && clip(scene.crop, composed.width, composed.height)) || {
    x: 0,
    y: 0,
    w: composed.width,
    h: composed.height,
  };
  const { border, borderColor, radius, opacity, background } = scene.finish;
  const out = surface(crop.w + border * 2, crop.h + border * 2);
  const ctx = context(out);

  const fill = opaque || background !== null ? (background ?? "#ffffff") : null;

  ctx.save();
  if (radius > 0) {
    roundRect(ctx, 0, 0, out.width, out.height, radius);
    ctx.clip();
  }
  if (border > 0) {
    ctx.fillStyle = borderColor;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.clearRect(border, border, crop.w, crop.h);
  }
  if (fill !== null) {
    ctx.fillStyle = fill;
    ctx.fillRect(border, border, crop.w, crop.h);
  }
  ctx.globalAlpha = opacity;
  ctx.drawImage(composed, crop.x, crop.y, crop.w, crop.h, border, border, crop.w, crop.h);
  ctx.restore();

  if (fill !== null && radius > 0 && opaque) {
    // JPEG has no transparency: the rounded corners show the background instead.
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, out.width, out.height);
  }

  return out;
}
