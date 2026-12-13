import type Editor from './Editor';
import { bounds, handlePoints } from './geometry';
import { normalize, type Mark, type Rect } from './scene';

/*
 * What the stage draws over the picture, in screen pixels: the crop frame, the area outside a crop,
 * and the selection. None of it is part of the picture or its export.
 */

export function paintOverlay(ed: Editor, ctx: CanvasRenderingContext2D): void {
  const crop = ed.drag?.type === 'crop' ? ed.drag.rect : ed.scene.crop;
  if (ed.tool === 'crop' && crop) paintCrop(ed, ctx, normalize(crop));
  else if (ed.scene.crop) paintOutside(ed, ctx, normalize(ed.scene.crop), ed.stageColor);

  const mark = ed.selectedMark();
  if (mark) paintSelection(ed, ctx, mark);
}

function screenRect(ed: Editor, r: Rect): Rect {
  const [x, y] = ed.toScreen(r.x, r.y);
  return { x, y, w: r.w * ed.scale, h: r.h * ed.scale };
}

/** Everything but `r` filled with `color`. */
function paintOutside(ed: Editor, ctx: CanvasRenderingContext2D, r: Rect, color: string): void {
  const s = screenRect(ed, r);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.rect(0, 0, ed.canvas.width, ed.canvas.height);
  ctx.rect(s.x, s.y, s.w, s.h);
  ctx.fill('evenodd');
  ctx.restore();
}

function paintCrop(ed: Editor, ctx: CanvasRenderingContext2D, r: Rect): void {
  const s = screenRect(ed, r);
  paintOutside(ed, ctx, r, 'rgba(10, 14, 22, 0.55)');
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1);
  // Thirds, to line things up by.
  ctx.globalAlpha = 0.5;
  for (const f of [1 / 3, 2 / 3]) {
    ctx.beginPath();
    ctx.moveTo(s.x + s.w * f, s.y);
    ctx.lineTo(s.x + s.w * f, s.y + s.h);
    ctx.moveTo(s.x, s.y + s.h * f);
    ctx.lineTo(s.x + s.w, s.y + s.h * f);
    ctx.stroke();
  }
  ctx.restore();
  paintHandles(ed, ctx, handlePoints(r));
}

function paintSelection(ed: Editor, ctx: CanvasRenderingContext2D, mark: Mark): void {
  if (mark.kind !== 'arrow') {
    const s = screenRect(ed, bounds(mark, ed.measure()));
    ctx.save();
    ctx.strokeStyle = ed.accent;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(s.x - 4, s.y - 4, s.w + 8, s.h + 8);
    ctx.restore();
  }
  paintHandles(ed, ctx, handlePoints(mark));
}

/** Handles at scene points, drawn the same size at any zoom. */
function paintHandles(ed: Editor, ctx: CanvasRenderingContext2D, points: number[]): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = ed.accent;
  ctx.lineWidth = 2;
  for (let i = 0; i < points.length; i += 2) {
    const [x, y] = ed.toScreen(points[i], points[i + 1]);
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
