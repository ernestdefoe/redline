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

// Whole translation keys, so every one is written out where the locale check can find it.
export const TOOL_LABELS: Record<Tool | 'highlighter', string> = {
  select: 'ernestdefoe-redline.forum.editor.tool.select',
  crop: 'ernestdefoe-redline.forum.editor.tool.crop',
  arrow: 'ernestdefoe-redline.forum.editor.tool.arrow',
  frame: 'ernestdefoe-redline.forum.editor.tool.frame',
  cover: 'ernestdefoe-redline.forum.editor.tool.cover',
  blur: 'ernestdefoe-redline.forum.editor.tool.blur',
  pen: 'ernestdefoe-redline.forum.editor.tool.pen',
  highlighter: 'ernestdefoe-redline.forum.editor.tool.highlighter',
  step: 'ernestdefoe-redline.forum.editor.tool.step',
  label: 'ernestdefoe-redline.forum.editor.tool.label',
};

export const COLOR_LABELS: Record<string, string> = {
  orange: 'ernestdefoe-redline.forum.editor.colors.orange',
  red: 'ernestdefoe-redline.forum.editor.colors.red',
  yellow: 'ernestdefoe-redline.forum.editor.colors.yellow',
  green: 'ernestdefoe-redline.forum.editor.colors.green',
  blue: 'ernestdefoe-redline.forum.editor.colors.blue',
  black: 'ernestdefoe-redline.forum.editor.colors.black',
  white: 'ernestdefoe-redline.forum.editor.colors.white',
};

export const OPTION_LABELS: Record<string, string> = {
  solid: 'ernestdefoe-redline.forum.editor.options.solid',
  dashed: 'ernestdefoe-redline.forum.editor.options.dashed',
  dotted: 'ernestdefoe-redline.forum.editor.options.dotted',
  end: 'ernestdefoe-redline.forum.editor.options.end',
  both: 'ernestdefoe-redline.forum.editor.options.both',
  none: 'ernestdefoe-redline.forum.editor.options.none',
  outline: 'ernestdefoe-redline.forum.editor.options.outline',
  filled: 'ernestdefoe-redline.forum.editor.options.filled',
  blur: 'ernestdefoe-redline.forum.editor.options.blur',
  pixelate: 'ernestdefoe-redline.forum.editor.options.pixelate',
  pen: 'ernestdefoe-redline.forum.editor.options.pen',
  highlighter: 'ernestdefoe-redline.forum.editor.options.highlighter',
  circle: 'ernestdefoe-redline.forum.editor.options.circle',
  square: 'ernestdefoe-redline.forum.editor.options.square',
  free: 'ernestdefoe-redline.forum.editor.options.free',
  ratio_4_3: 'ernestdefoe-redline.forum.editor.options.ratio_4_3',
  ratio_16_9: 'ernestdefoe-redline.forum.editor.options.ratio_16_9',
  s: 'ernestdefoe-redline.forum.editor.options.s',
  m: 'ernestdefoe-redline.forum.editor.options.m',
  l: 'ernestdefoe-redline.forum.editor.options.l',
};

export const HINTS: Record<string, string> = {
  select: 'ernestdefoe-redline.forum.editor.hints.select',
  cover: 'ernestdefoe-redline.forum.editor.hints.cover',
  blur: 'ernestdefoe-redline.forum.editor.hints.blur',
  step: 'ernestdefoe-redline.forum.editor.hints.step',
};
