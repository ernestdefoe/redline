import type { Dash } from './scene';

export type Tool = 'select' | 'crop' | 'arrow' | 'frame' | 'cover' | 'blur' | 'pen' | 'step' | 'label';

/** Tool, icon, keyboard shortcut. */
export const TOOLS: Array<[Tool, string, string]> = [
  ['select', 'fas fa-arrow-pointer', 'v'],
  ['crop', 'fas fa-crop-simple', 'c'],
  ['arrow', 'fas fa-arrow-right-long', 'a'],
  ['frame', 'far fa-square', 'r'],
  ['cover', 'fas fa-square', 'x'],
  ['blur', 'fas fa-droplet', 'b'],
  ['pen', 'fas fa-pen', 'p'],
  ['step', 'fas fa-1', 's'],
  ['label', 'fas fa-font', 't'],
];

export const COLORS: Array<[string, string]> = [
  ['orange', '#e8590c'],
  ['red', '#d6336c'],
  ['yellow', '#f2b84b'],
  ['green', '#2f9e44'],
  ['blue', '#2f6fde'],
  ['black', '#111318'],
  ['white', '#ffffff'],
];

export const RATIOS: Array<[string, number | null]> = [
  ['free', null],
  ['square', 1],
  ['ratio_4_3', 4 / 3],
  ['ratio_16_9', 16 / 9],
];

export const SIZES = { s: 0.7, m: 1, l: 1.45 };
export type Size = keyof typeof SIZES;

/** What the next mark gets, and what the panel edits when nothing is selected. */
export interface Style {
  color: string;
  thickness: number;
  dash: Dash;
  heads: 'end' | 'both' | 'none';
  filled: boolean;
  strength: number;
  pixelate: boolean;
  highlighter: boolean;
  square: boolean;
  size: Size;
  background: 'filled' | 'outline' | 'none';
  ratio: number | null;
}

export function defaultStyle(): Style {
  return {
    color: COLORS[0][1],
    thickness: 4,
    dash: 'solid',
    heads: 'end',
    filled: false,
    strength: 10,
    pixelate: false,
    highlighter: false,
    square: false,
    size: 'm',
    background: 'filled',
    ratio: null,
  };
}
