import type { Drag, Stage } from "./stage";
import { clamp, handleAt, handlePoints, hit, moveMark, resizeMark, sizeOf } from "./geometry";
import { normalize, type Mark, type Rect } from "./scene";

/*
 * Mouse, pen and touch on the stage, all through Pointer Events. One finger or the mouse draws,
 * moves and resizes; a second finger turns the gesture into a pinch (zoom and pan together).
 */

export function pointerDown(ed: Stage, e: PointerEvent): void {
  e.preventDefault();
  ed.finishLabel();
  // The control that had focus may be gone from the panel by now; shortcuts must keep working.
  if (!ed.root().contains(document.activeElement) || document.activeElement === document.body) ed.focusRoot();
  ed.hinted = true;
  ed.canvas.setPointerCapture(e.pointerId);
  ed.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (ed.pointers.size === 2) {
    startPinch(ed);
    return;
  }

  const [x, y] = ed.toScene(e);
  if (ed.space || e.button === 1) {
    ed.drag = { type: "pan", x: e.clientX, y: e.clientY, ox: ed.ox, oy: ed.oy };
    return;
  }
  if (ed.tool === "crop") {
    startCrop(ed, x, y, e);
    return;
  }

  const selected = ed.selectedMark();
  const handle = selected ? handleAt(handlePoints(selected), x, y, 14 / ed.scale) : -1;
  if (selected && handle >= 0) {
    ed.drag = { type: "handle", id: selected.id, handle, moved: false };
    return;
  }

  const target = hit(ed.scene.marks, x, y, 10 / ed.scale, ed.measure());
  if (ed.tool === "select" || (target && target.id === ed.selected)) {
    pick(ed, target, x, y, e);
    return;
  }

  ed.selected = null;
  startDraw(ed, x, y);
}

/** A second finger: whatever the first one started is dropped, and the gesture becomes a pinch. */
function startPinch(ed: Stage): void {
  ed.drag = null;
  const [a, b] = [...ed.pointers.values()];
  const box = ed.canvas.getBoundingClientRect();
  ed.pinch = {
    distance: Math.hypot(a.x - b.x, a.y - b.y),
    scale: ed.scale,
    cx: (a.x + b.x) / 2 - box.left,
    cy: (a.y + b.y) / 2 - box.top,
    ox: ed.ox,
    oy: ed.oy,
  };
  ed.dirty = true;
}

/** With Select (or on the mark already selected): pick it up, or pan when nothing is there. */
function pick(ed: Stage, target: Mark | null, x: number, y: number, e: PointerEvent): void {
  if (target) {
    ed.selected = target.id;
    ed.drag = { type: "move", id: target.id, x, y, moved: false };
    if (target.kind === "label" && e.detail > 1) ed.editingLabel = target.id;
  } else {
    ed.selected = null;
    ed.drag = { type: "pan", x: e.clientX, y: e.clientY, ox: ed.ox, oy: ed.oy };
  }
  ed.dirty = true;
  ed.redraw();
}

function startCrop(ed: Stage, x: number, y: number, e: PointerEvent): void {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  const crop = ed.scene.crop ? normalize(ed.scene.crop) : null;
  const handle = crop ? handleAt(handlePoints(crop), x, y, 14 / ed.scale) : -1;

  if (crop && handle >= 0) {
    // Dragging a corner: the opposite corner stays put.
    const anchor: [number, number] = [
      handle % 2 === 0 ? crop.x + crop.w : crop.x,
      handle < 2 ? crop.y + crop.h : crop.y,
    ];
    ed.drag = { type: "crop", rect: crop, anchor, x, y, moving: false };
  } else if (crop && x > crop.x && x < crop.x + crop.w && y > crop.y && y < crop.y + crop.h) {
    ed.drag = { type: "crop", rect: crop, anchor: null, x, y, moving: true };
  } else {
    ed.drag = { type: "crop", rect: { x, y, w: 0, h: 0 }, anchor: [x, y], x, y, moving: false };
  }
}

function startDraw(ed: Stage, x: number, y: number): void {
  const id = ed.nextId++;
  const s = ed.style;

  if (ed.tool === "step") {
    const n = ed.nextStep();
    ed.change((scene) =>
      scene.marks.push({
        id,
        kind: "step",
        x,
        y,
        n,
        color: s.color,
        size: ed.sizeFor("step", s.size),
        square: s.square,
      }),
    );
    ed.selected = id;
    ed.drag = { type: "move", id, x, y, moved: true };
    return;
  }

  if (ed.tool === "label") {
    ed.change((scene) =>
      scene.marks.push({
        id,
        kind: "label",
        x,
        y,
        text: "",
        color: s.color,
        size: ed.sizeFor("label", s.size),
        background: s.background,
      }),
    );
    ed.selected = id;
    ed.editingLabel = id;
    ed.redraw();
    return;
  }

  const mark = newShape(ed, id, x, y);
  if (mark) ed.drag = { type: "draw", mark, x, y };
}

/** The mark a drag draws, before it has any size. */
function newShape(ed: Stage, id: number, x: number, y: number): Mark | null {
  const s = ed.style;
  const width = s.thickness * ed.unit;
  const rect = { x, y, w: 0, h: 0 };

  switch (ed.tool) {
    case "arrow":
      return { id, kind: "arrow", x1: x, y1: y, x2: x, y2: y, color: s.color, width, dash: s.dash, heads: s.heads };
    case "frame":
      return { id, kind: "frame", ...rect, color: s.color, width, dash: s.dash, filled: s.filled };
    case "cover":
      return { id, kind: "cover", ...rect, color: s.color };
    case "blur":
      return { id, kind: "blur", ...rect, strength: s.strength * ed.unit, pixelate: s.pixelate };
    case "pen":
      return { id, kind: "pen", points: [x, y], color: s.color, width, highlighter: s.highlighter };
    default:
      return null;
  }
}

export function pointerMove(ed: Stage, e: PointerEvent): void {
  if (!ed.pointers.has(e.pointerId)) return;
  ed.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (ed.pinch && ed.pointers.size === 2) {
    pinchMove(ed);
    return;
  }

  const drag = ed.drag;
  if (!drag) return;
  const [x, y] = ed.toScene(e);

  if (drag.type === "pan") {
    ed.ox = drag.ox + e.clientX - drag.x;
    ed.oy = drag.oy + e.clientY - drag.y;
  } else if (drag.type === "draw") drawMove(drag, x, y, e.shiftKey);
  else if (drag.type === "crop") cropMove(ed, drag, x, y);
  else markMove(ed, drag, x, y);

  ed.dirty = true;
}

function pinchMove(ed: Stage): void {
  const [a, b] = [...ed.pointers.values()];
  const box = ed.canvas.getBoundingClientRect();
  const p = ed.pinch!;
  const scale = clamp((p.scale * Math.hypot(a.x - b.x, a.y - b.y)) / (p.distance || 1), 0.05, 8);
  // The point between the fingers stays under them, wherever they move.
  ed.scale = scale;
  ed.ox = (a.x + b.x) / 2 - box.left - ((p.cx - p.ox) * scale) / p.scale;
  ed.oy = (a.y + b.y) / 2 - box.top - ((p.cy - p.oy) * scale) / p.scale;
  ed.dirty = true;
  ed.redraw();
}

function drawMove(drag: Extract<Drag, { type: "draw" }>, x: number, y: number, square: boolean): void {
  const mark = drag.mark;
  if (mark.kind === "arrow") {
    mark.x2 = x;
    mark.y2 = y;
  } else if (mark.kind === "pen") {
    mark.points.push(x, y);
  } else if (mark.kind === "frame" || mark.kind === "cover" || mark.kind === "blur") {
    let w = x - drag.x;
    let h = y - drag.y;
    if (square) w = h = Math.sign(w || 1) * Math.max(Math.abs(w), Math.abs(h));
    Object.assign(mark, { w, h });
  }
}

/** Moving or resizing a mark: the first move of a drag is one undo step. */
function markMove(ed: Stage, drag: Extract<Drag, { type: "move" | "handle" }>, x: number, y: number): void {
  if (!drag.moved) ed.history.record(ed.scene);
  drag.moved = true;

  if (drag.type === "move") {
    const [dx, dy] = [x - drag.x, y - drag.y];
    drag.x = x;
    drag.y = y;
    ed.scene.marks = ed.scene.marks.map((other) => (other.id === drag.id ? moveMark(other, dx, dy) : other));
  } else {
    ed.scene.marks = ed.scene.marks.map((other) =>
      other.id === drag.id ? resizeMark(other, drag.handle, x, y) : other,
    );
  }
}

function cropMove(ed: Stage, drag: Extract<Drag, { type: "crop" }>, x: number, y: number): void {
  const { width: W, height: H } = ed.base;

  if (drag.moving) {
    const r = drag.rect;
    drag.rect = { ...r, x: clamp(r.x + x - drag.x, 0, W - r.w), y: clamp(r.y + y - drag.y, 0, H - r.h) };
    drag.x = x;
    drag.y = y;
    return;
  }

  const [ax, ay] = drag.anchor!;
  const w = clamp(x, 0, W) - ax;
  const h = ed.style.ratio !== null ? (Math.sign(y - ay || 1) * Math.abs(w)) / ed.style.ratio : clamp(y, 0, H) - ay;
  const r = normalize({ x: ax, y: ay, w, h });
  drag.rect = { x: clamp(r.x, 0, W), y: clamp(r.y, 0, H), w: Math.min(r.w, W - r.x), h: Math.min(r.h, H - r.y) };
}

export function pointerUp(ed: Stage, e: PointerEvent): void {
  ed.pointers.delete(e.pointerId);
  if (ed.pinch) {
    if (ed.pointers.size < 2) ed.pinch = null;
    return;
  }

  const drag = ed.drag;
  ed.drag = null;
  if (drag?.type === "draw") finishDraw(ed, drag.mark);
  if (drag?.type === "crop" && drag.rect.w * ed.scale > 8 && drag.rect.h * ed.scale > 8)
    ed.change((scene) => (scene.crop = drag.rect));

  ed.dirty = true;
  ed.redraw();
}

/** A mark drawn out far enough to mean it (not a stray click) joins the scene. */
function finishDraw(ed: Stage, mark: Mark): void {
  const big = mark.kind === "pen" ? mark.points.length > 4 : Math.hypot(...sizeOf(mark)) * ed.scale > 6;
  if (!big) return;
  const finished =
    mark.kind === "arrow" || mark.kind === "pen" ? mark : ({ ...mark, ...normalize(mark as Rect) } as Mark);
  ed.change((scene) => scene.marks.push(finished));
  ed.selected = mark.id;
}

/** Ctrl or ⌘ with the wheel (and trackpad pinches) zoom at the pointer; the wheel alone pans. */
export function wheel(ed: Stage, e: WheelEvent): void {
  e.preventDefault();
  const box = ed.canvas.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey) ed.zoomBy(Math.exp(-e.deltaY / 300), e.clientX - box.left, e.clientY - box.top);
  else {
    ed.ox -= e.deltaX;
    ed.oy -= e.deltaY;
    ed.dirty = true;
  }
  ed.redraw();
}
