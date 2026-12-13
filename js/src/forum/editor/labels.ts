import type { Tool } from './options';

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
