import type { Style, Tool } from "./options";
import type { History, Mark, Rect, Scene } from "./scene";
import type { Surface } from "./render";

export type Drag =
  | { type: "pan"; x: number; y: number; ox: number; oy: number }
  | { type: "draw"; mark: Mark; x: number; y: number }
  | { type: "move"; id: number; x: number; y: number; moved: boolean }
  | { type: "handle"; id: number; handle: number; moved: boolean }
  | { type: "crop"; rect: Rect; anchor: [number, number] | null; x: number; y: number; moving: boolean };

export interface Pinch {
  distance: number;
  scale: number;
  cx: number;
  cy: number;
  ox: number;
  oy: number;
}

/**
 * What the pointer handling (./gestures) and the overlay (./overlay) need from an editor. Each
 * forum's editor view implements it: the drawing core never knows which one it is in.
 */
export interface Stage {
  scene: Scene;
  history: History;
  tool: Tool;
  style: Style;
  selected: number | null;
  editingLabel: number | null;
  drag: Drag | null;
  pinch: Pinch | null;
  pointers: Map<number, { x: number; y: number }>;
  base: Surface;
  canvas: HTMLCanvasElement;
  scale: number;
  ox: number;
  oy: number;
  unit: number;
  nextId: number;
  space: boolean;
  hinted: boolean;
  dirty: boolean;
  accent: string;
  stageColor: string;
  root(): HTMLElement;
  redraw(): void;
  focusRoot(): void;
  finishLabel(): void;
  selectedMark(): Mark | null;
  nextStep(): number;
  measure(): CanvasRenderingContext2D;
  sizeFor(kind: "step" | "label", size: Style["size"]): number;
  change(apply: (scene: Scene) => void, merge?: string): void;
  zoomBy(factor: number, cx?: number, cy?: number): void;
  toScreen(x: number, y: number): [number, number];
  toScene(e: { clientX: number; clientY: number }): [number, number];
}
