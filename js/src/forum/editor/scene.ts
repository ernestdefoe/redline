/**
 * What a picture's edit is made of. Coordinates are pixels of the picture after rotation, so a
 * mark stays on what it points at however the picture is zoomed, and export draws it at full size.
 */

export type Dash = "solid" | "dashed" | "dotted";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Mark =
  | {
      id: number;
      kind: "arrow";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      width: number;
      dash: Dash;
      heads: "end" | "both" | "none";
    }
  | ({ id: number; kind: "frame"; color: string; width: number; dash: Dash; filled: boolean } & Rect)
  | ({ id: number; kind: "cover"; color: string } & Rect)
  | ({ id: number; kind: "blur"; strength: number; pixelate: boolean } & Rect)
  | { id: number; kind: "pen"; points: number[]; color: string; width: number; highlighter: boolean }
  | { id: number; kind: "step"; x: number; y: number; n: number; color: string; size: number; square: boolean }
  | {
      id: number;
      kind: "label";
      x: number;
      y: number;
      text: string;
      color: string;
      size: number;
      background: "filled" | "outline" | "none";
    };

/** The whole picture's finish: drawn around and under it on export. */
export interface Finish {
  border: number;
  borderColor: string;
  radius: number;
  opacity: number;
  background: string | null;
}

export interface Scene {
  rotation: 0 | 90 | 180 | 270;
  flip: boolean;
  crop: Rect | null;
  marks: Mark[];
  finish: Finish;
}

export function emptyScene(): Scene {
  return {
    rotation: 0,
    flip: false,
    crop: null,
    marks: [],
    finish: { border: 0, borderColor: "#ffffff", radius: 0, opacity: 1, background: null },
  };
}

export function cloneScene(scene: Scene): Scene {
  return JSON.parse(JSON.stringify(scene)) as Scene;
}

export function normalize(r: Rect): Rect {
  return { x: Math.min(r.x, r.x + r.w), y: Math.min(r.y, r.y + r.h), w: Math.abs(r.w), h: Math.abs(r.h) };
}

/** A point turned a quarter clockwise in a picture `h` high (before the turn). */
function turn(x: number, y: number, h: number): [number, number] {
  return [h - y, x];
}

/** The scene after a quarter turn clockwise of a picture `h` high, every mark and the crop with it. */
export function turnScene(scene: Scene, h: number): Scene {
  const next = cloneScene(scene);
  const rect = (r: Rect): Rect => {
    const [x, y] = turn(r.x, r.y + r.h, h);
    return { x, y, w: r.h, h: r.w };
  };

  // The base picture is turned first and mirrored after, so a turn of a mirrored picture runs
  // the other way round underneath.
  next.rotation = ((scene.rotation + (scene.flip ? 270 : 90)) % 360) as Scene["rotation"];
  if (next.crop) next.crop = rect(next.crop);

  next.marks = next.marks.map((mark): Mark => {
    switch (mark.kind) {
      case "arrow": {
        const [x1, y1] = turn(mark.x1, mark.y1, h);
        const [x2, y2] = turn(mark.x2, mark.y2, h);
        return { ...mark, x1, y1, x2, y2 };
      }
      case "pen": {
        const points: number[] = [];
        for (let i = 0; i < mark.points.length; i += 2) points.push(...turn(mark.points[i], mark.points[i + 1], h));
        return { ...mark, points };
      }
      case "step":
      case "label": {
        const [x, y] = turn(mark.x, mark.y, h);
        return { ...mark, x, y };
      }
      default:
        return { ...mark, ...rect(mark) };
    }
  });

  return next;
}

/** The scene mirrored left to right in a picture `w` wide. */
export function flipScene(scene: Scene, w: number): Scene {
  const next = cloneScene(scene);
  const fx = (x: number) => w - x;

  next.flip = !scene.flip;
  if (next.crop) next.crop = { ...next.crop, x: w - next.crop.x - next.crop.w };

  next.marks = next.marks.map((mark): Mark => {
    switch (mark.kind) {
      case "arrow":
        return { ...mark, x1: fx(mark.x1), x2: fx(mark.x2) };
      case "pen":
        return { ...mark, points: mark.points.map((v, i) => (i % 2 === 0 ? fx(v) : v)) };
      case "step":
        return { ...mark, x: fx(mark.x) };
      case "label":
        return { ...mark, x: fx(mark.x) };
      default:
        return { ...mark, x: w - mark.x - mark.w };
    }
  });

  return next;
}

/** Undo and redo, as whole-scene snapshots: a scene is small, and this cannot drift. */
export class History {
  private past: string[] = [];
  private future: string[] = [];

  constructor(private readonly limit = 100) {}

  record(scene: Scene): void {
    this.past.push(JSON.stringify(scene));
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  undo(current: Scene): Scene | null {
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(JSON.stringify(current));
    return JSON.parse(previous) as Scene;
  }

  redo(current: Scene): Scene | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(JSON.stringify(current));
    return JSON.parse(next) as Scene;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }
}
