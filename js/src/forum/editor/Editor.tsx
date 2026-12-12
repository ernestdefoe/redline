import app from 'flarum/forum/app';
import Component, { type ComponentAttrs } from 'flarum/common/Component';
import Icon from 'flarum/common/components/Icon';
import extractText from 'flarum/common/utils/extractText';
import type Mithril from 'mithril';
import { baseOf, compose, drawMark, labelBox, surface, type Surface } from './render';
import { cloneScene, emptyScene, flipScene, History, normalize, turnScene, type Dash, type Mark, type Rect, type Scene } from './scene';

export type Tool = 'select' | 'crop' | 'arrow' | 'frame' | 'cover' | 'blur' | 'pen' | 'step' | 'label';

export interface EditorAttrs extends ComponentAttrs {
  source: ImageBitmap;
  name: string;
  primary: string;
  onDone: (scene: Scene | null, base: Surface | null) => void;
}

const TOOLS: Array<[Tool, string, string]> = [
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

const COLORS: Array<[string, string]> = [
  ['orange', '#e8590c'],
  ['red', '#d6336c'],
  ['yellow', '#f2b84b'],
  ['green', '#2f9e44'],
  ['blue', '#2f6fde'],
  ['black', '#111318'],
  ['white', '#ffffff'],
];

const RATIOS: Array<[string, number | null]> = [
  ['free', null],
  ['square', 1],
  ['ratio_4_3', 4 / 3],
  ['ratio_16_9', 16 / 9],
];

const SIZES = { s: 0.7, m: 1, l: 1.45 };

const TOOL_LABELS: Record<Tool | 'highlighter', string> = {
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

const COLOR_LABELS: Record<string, string> = {
  orange: 'ernestdefoe-redline.forum.editor.colors.orange',
  red: 'ernestdefoe-redline.forum.editor.colors.red',
  yellow: 'ernestdefoe-redline.forum.editor.colors.yellow',
  green: 'ernestdefoe-redline.forum.editor.colors.green',
  blue: 'ernestdefoe-redline.forum.editor.colors.blue',
  black: 'ernestdefoe-redline.forum.editor.colors.black',
  white: 'ernestdefoe-redline.forum.editor.colors.white',
};

const OPTION_LABELS: Record<string, string> = {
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

const HINTS: Record<string, string> = {
  select: 'ernestdefoe-redline.forum.editor.hints.select',
  cover: 'ernestdefoe-redline.forum.editor.hints.cover',
  blur: 'ernestdefoe-redline.forum.editor.hints.blur',
  step: 'ernestdefoe-redline.forum.editor.hints.step',
};
type Size = keyof typeof SIZES;

interface Style {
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

type Drag =
  | { type: 'pan'; x: number; y: number; ox: number; oy: number }
  | { type: 'draw'; mark: Mark; x: number; y: number }
  | { type: 'move'; id: number; x: number; y: number; moved: boolean }
  | { type: 'handle'; id: number; handle: number; moved: boolean }
  | { type: 'crop'; rect: Rect; anchor: [number, number] | null; x: number; y: number; moving: boolean };

const t = (key: string, params: Record<string, any> = {}) => app.translator.trans(key, params);

/**
 * The editor: a full-window dialog over the composer. The scene is drawn at the picture's own
 * size on `composite` and shown scaled on the stage; export (render.flatten) redraws it once more
 * at full size, so what is saved never depends on the zoom.
 */
export default class Editor extends Component<EditorAttrs> {
  scene: Scene = emptyScene();
  history = new History();
  tool: Tool = 'arrow';
  selected: number | null = null;
  style: Style = {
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
  finishOpen = false;
  /** The zoom and pan hint goes once the stage has been used: it would sit over the picture. */
  hinted = false;
  editingLabel: number | null = null;

  base!: Surface;
  composite!: Surface;
  canvas!: HTMLCanvasElement;
  stage!: HTMLElement;
  scale = 1;
  ox = 0;
  oy = 0;
  unit = 1;
  nextId = 1;
  dirty = true;
  frame = 0;
  space = false;
  drag: Drag | null = null;
  pointers = new Map<number, { x: number; y: number }>();
  pinch: { distance: number; scale: number; cx: number; cy: number; ox: number; oy: number } | null = null;
  resize?: ResizeObserver;
  previousFocus: Element | null = null;

  oninit(vnode: Mithril.Vnode<EditorAttrs, this>) {
    super.oninit(vnode);
    this.base = baseOf(this.attrs.source, this.scene);
    this.composite = surface(this.base.width, this.base.height);
    this.unit = Math.max(1, Math.min(this.base.width, this.base.height) / 500);
  }

  view() {
    const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

    return (
      <div
        className="Redline"
        role="dialog"
        aria-modal="true"
        aria-label={t('ernestdefoe-redline.forum.editor.title')}
        tabindex="-1"
        onkeydown={this.onkeydown.bind(this)}
        onkeyup={this.onkeyup.bind(this)}
      >
        <header className="Redline-bar">
          {narrow ? (
            <button type="button" className="Button Button--link Redline-cancel" onclick={() => this.cancel()}>
              {t('ernestdefoe-redline.forum.editor.cancel')}
            </button>
          ) : null}
          <div className="Redline-title">
            <h2>{t('ernestdefoe-redline.forum.editor.title')}</h2>
            <span className="Redline-meta">
              {this.attrs.name} · {this.base.width} × {this.base.height}
            </span>
          </div>
          {narrow ? null : this.historyButtons()}
          <div className="Redline-actions">
            {narrow ? null : (
              <button type="button" className="Button" onclick={() => this.cancel()}>
                {t('ernestdefoe-redline.forum.editor.cancel')}
              </button>
            )}
            <button type="button" className="Button Button--primary" onclick={() => this.done()}>
              {narrow ? t('ernestdefoe-redline.forum.editor.done_short') : this.attrs.primary}
            </button>
          </div>
        </header>

        <nav className="Redline-tools" aria-label={t('ernestdefoe-redline.forum.editor.tools')}>
          {TOOLS.map(([tool, iconName, key]) => (
            <button
              type="button"
              className={'Redline-tool' + (this.tool === tool ? ' is-active' : '')}
              aria-pressed={this.tool === tool ? 'true' : 'false'}
              title={`${extractText(t(TOOL_LABELS[tool]))} (${key.toUpperCase()})`}
              onclick={() => this.setTool(tool)}
            >
              <Icon name={iconName} />
              <span>{t(TOOL_LABELS[tool])}</span>
            </button>
          ))}
        </nav>

        <div className="Redline-stage" oncreate={this.mountStage.bind(this)} onremove={() => this.resize?.disconnect()}>
          <canvas
            className={`Redline-canvas Redline-canvas--${this.tool}${this.space || this.drag?.type === 'pan' ? ' is-panning' : ''}`}
            onpointerdown={this.onpointerdown.bind(this)}
            onpointermove={this.onpointermove.bind(this)}
            onpointerup={this.onpointerup.bind(this)}
            onpointercancel={this.onpointerup.bind(this)}
            aria-label={t('ernestdefoe-redline.forum.editor.canvas')}
            role="img"
          />
          {this.labelInput()}
          {this.hinted ? null : (
            <p className="Redline-hint">
              {narrow ? t('ernestdefoe-redline.forum.editor.hint_touch') : t('ernestdefoe-redline.forum.editor.hint_pointer')}
            </p>
          )}
        </div>

        <div className="Redline-zoom">
          {narrow ? this.historyButtons() : null}
          <button
            type="button"
            className="Button Button--icon"
            aria-label={t('ernestdefoe-redline.forum.editor.zoom_out')}
            onclick={() => this.zoomBy(1 / 1.25)}
          >
            <Icon name="fas fa-minus" />
          </button>
          <output className="Redline-zoomValue">{Math.round(this.scale * 100)}%</output>
          <button
            type="button"
            className="Button Button--icon"
            aria-label={t('ernestdefoe-redline.forum.editor.zoom_in')}
            onclick={() => this.zoomBy(1.25)}
          >
            <Icon name="fas fa-plus" />
          </button>
          <button type="button" className="Button" onclick={() => this.fit()}>
            {t('ernestdefoe-redline.forum.editor.fit')}
          </button>
        </div>

        <aside className="Redline-panel" aria-label={t('ernestdefoe-redline.forum.editor.settings')}>
          {this.panel()}
        </aside>
      </div>
    );
  }

  historyButtons(): Mithril.Children {
    return (
      <div className="Redline-history">
        <button
          type="button"
          className="Button Button--icon"
          aria-label={t('ernestdefoe-redline.forum.editor.undo')}
          title={t('ernestdefoe-redline.forum.editor.undo')}
          disabled={!this.history.canUndo}
          onclick={() => this.undo()}
        >
          <Icon name="fas fa-rotate-left" />
        </button>
        <button
          type="button"
          className="Button Button--icon"
          aria-label={t('ernestdefoe-redline.forum.editor.redo')}
          title={t('ernestdefoe-redline.forum.editor.redo')}
          disabled={!this.history.canRedo}
          onclick={() => this.redo()}
        >
          <Icon name="fas fa-rotate-right" />
        </button>
      </div>
    );
  }

  selectedMark(): Mark | null {
    return this.scene.marks.find((mark) => mark.id === this.selected) ?? null;
  }

  /** The style a control shows: the selected mark's, or what the next mark will get. */
  shown<K extends keyof Style>(key: K): Style[K] {
    const mark = this.selectedMark() as Record<string, unknown> | null;
    const fromMark: Record<string, unknown> | null = mark && {
      color: mark.color,
      thickness: typeof mark.width === 'number' ? Math.round((mark.width as number) / this.unit) : undefined,
      dash: mark.dash,
      heads: mark.heads,
      filled: mark.filled,
      strength: typeof mark.strength === 'number' ? Math.round((mark.strength as number) / this.unit) : undefined,
      pixelate: mark.pixelate,
      highlighter: mark.highlighter,
      square: mark.square,
      background: mark.background,
    };
    const value = fromMark?.[key];
    return (value === undefined ? this.style[key] : value) as Style[K];
  }

  setStyle<K extends keyof Style>(key: K, value: Style[K]): void {
    this.style[key] = value;
    const mark = this.selectedMark();
    if (!mark) return;

    const patch: Record<string, unknown> = {};
    if (key === 'thickness' && 'width' in mark) patch.width = (value as number) * this.unit;
    else if (key === 'strength' && mark.kind === 'blur') patch.strength = (value as number) * this.unit;
    else if (key === 'size' && (mark.kind === 'step' || mark.kind === 'label')) patch.size = this.sizeFor(mark.kind, value as Size);
    else if (key in mark) patch[key] = value;

    if (Object.keys(patch).length)
      this.change((scene) => (scene.marks = scene.marks.map((other) => (other.id === mark.id ? ({ ...other, ...patch } as Mark) : other))));
  }

  panel(): Mithril.Children {
    const mark = this.selectedMark();
    const kind = mark?.kind ?? this.tool;
    const has = (...kinds: string[]) => kinds.includes(kind);

    return [
      <h3 className="Redline-panelTitle">
        {t(TOOL_LABELS[mark ? (mark.kind === 'pen' && mark.highlighter ? 'highlighter' : mark.kind) : this.tool])}
      </h3>,

      has('arrow', 'frame', 'cover', 'pen', 'step', 'label') ? (
        <div className="Redline-field">
          <span className="Redline-label">{t('ernestdefoe-redline.forum.editor.color')}</span>
          <div className="Redline-swatches" role="radiogroup" aria-label={t('ernestdefoe-redline.forum.editor.color')}>
            {COLORS.map(([name, hex]) => (
              <button
                type="button"
                role="radio"
                aria-checked={this.shown('color') === hex ? 'true' : 'false'}
                aria-label={t(COLOR_LABELS[name])}
                className={'Redline-swatch' + (this.shown('color') === hex ? ' is-active' : '')}
                style={{ '--swatch': hex }}
                onclick={() => this.setStyle('color', hex)}
              />
            ))}
          </div>
        </div>
      ) : null,

      has('arrow', 'frame', 'pen') ? this.range('thickness', t('ernestdefoe-redline.forum.editor.thickness'), 1, 16, (v) => `${v}`) : null,
      has('blur') ? this.range('strength', t('ernestdefoe-redline.forum.editor.strength'), 3, 24, (v) => `${Math.round((v / 24) * 100)}%`) : null,

      has('arrow', 'frame') ? this.segmented('dash', t('ernestdefoe-redline.forum.editor.line'), ['solid', 'dashed', 'dotted']) : null,
      has('arrow') ? this.segmented('heads', t('ernestdefoe-redline.forum.editor.heads'), ['end', 'both', 'none']) : null,
      has('frame') ? this.segmented('filled', t('ernestdefoe-redline.forum.editor.frame_style'), [false, true], ['outline', 'filled']) : null,
      has('blur') ? this.segmented('pixelate', t('ernestdefoe-redline.forum.editor.effect'), [false, true], ['blur', 'pixelate']) : null,
      has('pen') ? this.segmented('highlighter', t('ernestdefoe-redline.forum.editor.pen_kind'), [false, true], ['pen', 'highlighter']) : null,
      has('step') ? this.segmented('square', t('ernestdefoe-redline.forum.editor.shape'), [false, true], ['circle', 'square']) : null,
      has('label') ? this.segmented('background', t('ernestdefoe-redline.forum.editor.background'), ['filled', 'outline', 'none']) : null,
      has('step', 'label') ? this.segmented('size', t('ernestdefoe-redline.forum.editor.size'), ['s', 'm', 'l']) : null,

      kind === 'crop' ? this.cropControls() : null,
      this.hint(kind),

      <div className="Redline-finish">
        <button
          type="button"
          className="Button Redline-finishToggle"
          aria-expanded={this.finishOpen ? 'true' : 'false'}
          onclick={() => (this.finishOpen = !this.finishOpen)}
        >
          {t('ernestdefoe-redline.forum.editor.finish.toggle')}
          <Icon name={this.finishOpen ? 'fas fa-chevron-up' : 'fas fa-chevron-down'} />
        </button>
        {this.finishOpen ? this.finishControls() : null}
        <p className="Redline-privacy">{t('ernestdefoe-redline.forum.editor.privacy')}</p>
      </div>,
    ];
  }

  hint(kind: string): Mithril.Children {
    const key = HINTS[kind];
    if (!key) return null;
    const next = Math.max(0, ...this.scene.marks.map((other) => (other.kind === 'step' ? other.n : 0))) + 1;
    if (kind === 'blur') {
      return (
        <div className="Redline-note Redline-note--warning" role="note">
          <Icon name="fas fa-triangle-exclamation" />
          <span>
            {t(key)}{' '}
            <button type="button" className="Button Button--link" onclick={() => this.setTool('cover')}>
              {t('ernestdefoe-redline.forum.editor.use_cover')}
            </button>
          </span>
        </div>
      );
    }
    return <p className="Redline-note">{t(key, { number: next })}</p>;
  }

  range(key: 'thickness' | 'strength', label: Mithril.Children, min: number, max: number, format: (v: number) => string): Mithril.Children {
    const value = this.shown(key);
    const id = `Redline-${key}`;
    return (
      <div className="Redline-field">
        <label className="Redline-label" for={id}>
          {label}
          <span>{format(value)}</span>
        </label>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          value={value}
          oninput={(e: InputEvent) => this.setStyle(key, Number((e.target as HTMLInputElement).value))}
        />
      </div>
    );
  }

  segmented<K extends keyof Style>(key: K, label: Mithril.Children, values: Array<Style[K]>, names?: string[]): Mithril.Children {
    const current = key === 'size' ? this.sizeOfSelected() : this.shown(key);
    return (
      <div className="Redline-field">
        <span className="Redline-label">{label}</span>
        <div className="Redline-segmented" role="radiogroup" aria-label={String(label)}>
          {values.map((value, i) => (
            <button
              type="button"
              role="radio"
              aria-checked={current === value ? 'true' : 'false'}
              className={current === value ? 'is-active' : ''}
              onclick={() => this.setStyle(key, value)}
            >
              {t(OPTION_LABELS[names ? names[i] : String(value)])}
            </button>
          ))}
        </div>
      </div>
    );
  }

  sizeOfSelected(): Size {
    const mark = this.selectedMark();
    if (mark && (mark.kind === 'step' || mark.kind === 'label')) {
      const ratio = mark.size / this.sizeFor(mark.kind, 'm');
      return ratio < 0.85 ? 's' : ratio > 1.2 ? 'l' : 'm';
    }
    return this.style.size;
  }

  sizeFor(kind: 'step' | 'label', size: Size): number {
    return Math.round((kind === 'step' ? 30 : 20) * this.unit * SIZES[size]);
  }

  cropControls(): Mithril.Children {
    return [
      <div className="Redline-field">
        <span className="Redline-label">{t('ernestdefoe-redline.forum.editor.crop_shape')}</span>
        <div className="Redline-segmented" role="radiogroup" aria-label={t('ernestdefoe-redline.forum.editor.crop_shape')}>
          {RATIOS.map(([name, ratio]) => (
            <button
              type="button"
              role="radio"
              aria-checked={this.style.ratio === ratio ? 'true' : 'false'}
              className={this.style.ratio === ratio ? 'is-active' : ''}
              onclick={() => this.setRatio(ratio)}
            >
              {t(OPTION_LABELS[name])}
            </button>
          ))}
        </div>
      </div>,
      <div className="Redline-field">
        <span className="Redline-label">{t('ernestdefoe-redline.forum.editor.turn')}</span>
        <div className="Redline-buttons">
          <button type="button" className="Button" onclick={() => this.turn(3)}>
            <Icon name="fas fa-rotate-left" /> {t('ernestdefoe-redline.forum.editor.options.left')}
          </button>
          <button type="button" className="Button" onclick={() => this.turn(1)}>
            <Icon name="fas fa-rotate-right" /> {t('ernestdefoe-redline.forum.editor.options.right')}
          </button>
          <button type="button" className="Button" onclick={() => this.flip()}>
            <Icon name="fas fa-left-right" /> {t('ernestdefoe-redline.forum.editor.options.flip')}
          </button>
        </div>
      </div>,
      this.scene.crop ? (
        <button type="button" className="Button Button--link" onclick={() => this.change((s) => (s.crop = null))}>
          {t('ernestdefoe-redline.forum.editor.crop_reset')}
        </button>
      ) : null,
    ];
  }

  finishControls(): Mithril.Children {
    const finish = this.scene.finish;
    const set = (patch: Partial<Scene['finish']>) => this.change((s) => Object.assign(s.finish, patch), 'finish');
    const labels = {
      border: 'ernestdefoe-redline.forum.editor.finish.border',
      radius: 'ernestdefoe-redline.forum.editor.finish.radius',
      opacity: 'ernestdefoe-redline.forum.editor.finish.opacity',
      borderColor: 'ernestdefoe-redline.forum.editor.finish.border_color',
      background: 'ernestdefoe-redline.forum.editor.finish.background',
    };
    const slider = (key: 'border' | 'radius' | 'opacity', min: number, max: number, value: number, write: (v: number) => number, show: string) => (
      <div className="Redline-field">
        <label className="Redline-label" for={`Redline-${key}`}>
          {t(labels[key])}
          <span>{show}</span>
        </label>
        <input
          id={`Redline-${key}`}
          type="range"
          min={min}
          max={max}
          value={value}
          oninput={(e: InputEvent) => set({ [key]: write(Number((e.target as HTMLInputElement).value)) })}
        />
      </div>
    );
    const swatches = (key: 'borderColor' | 'background', withNone: boolean) => (
      <div className="Redline-swatches" role="radiogroup" aria-label={extractText(t(labels[key]))}>
        {withNone ? (
          <button
            type="button"
            role="radio"
            aria-checked={finish.background === null ? 'true' : 'false'}
            aria-label={t('ernestdefoe-redline.forum.editor.finish.none')}
            className={'Redline-swatch Redline-swatch--none' + (finish.background === null ? ' is-active' : '')}
            onclick={() => set({ background: null })}
          />
        ) : null}
        {COLORS.map(([name, hex]) => (
          <button
            type="button"
            role="radio"
            aria-checked={finish[key] === hex ? 'true' : 'false'}
            aria-label={t(COLOR_LABELS[name])}
            className={'Redline-swatch' + (finish[key] === hex ? ' is-active' : '')}
            style={{ '--swatch': hex }}
            onclick={() => set({ [key]: hex })}
          />
        ))}
      </div>
    );
    const scale = this.unit;

    return (
      <div className="Redline-finishBody">
        {slider('border', 0, 24, Math.round(finish.border / scale), (v) => Math.round(v * scale), `${Math.round(finish.border / scale)}`)}
        {finish.border > 0 ? swatches('borderColor', false) : null}
        {slider('radius', 0, 40, Math.round(finish.radius / scale), (v) => Math.round(v * scale), `${Math.round(finish.radius / scale)}`)}
        {slider('opacity', 20, 100, Math.round(finish.opacity * 100), (v) => v / 100, `${Math.round(finish.opacity * 100)}%`)}
        <div className="Redline-field">
          <span className="Redline-label">{t('ernestdefoe-redline.forum.editor.finish.background')}</span>
          {swatches('background', true)}
        </div>
      </div>
    );
  }

  labelInput(): Mithril.Children {
    const mark = this.scene.marks.find((other) => other.id === this.editingLabel);
    if (!mark || mark.kind !== 'label') return null;
    const [x, y] = this.toScreen(mark.x, mark.y);

    return (
      <input
        className="Redline-labelInput"
        aria-label={t('ernestdefoe-redline.forum.editor.label_text')}
        value={mark.text}
        style={{ left: `${x}px`, top: `${y}px`, fontSize: `${Math.max(14, mark.size * this.scale)}px` }}
        oncreate={(v: Mithril.VnodeDOM) => (v.dom as HTMLInputElement).focus()}
        oninput={(e: InputEvent) => {
          mark.text = (e.target as HTMLInputElement).value;
          this.dirty = true;
        }}
        onkeydown={(e: KeyboardEvent) => {
          e.stopPropagation();
          if (e.key === 'Enter' || e.key === 'Escape') this.finishLabel();
        }}
        onblur={() => this.finishLabel()}
      />
    );
  }

  finishLabel(): void {
    const id = this.editingLabel;
    if (id === null) return;
    this.editingLabel = null;
    const mark = this.scene.marks.find((other) => other.id === id);
    if (mark?.kind === 'label' && !mark.text.trim()) this.scene.marks = this.scene.marks.filter((other) => other.id !== id);
    this.dirty = true;
    this.focusRoot();
  }

  /** Every change goes through here, so undo sees it. `merge` folds slider drags into one step. */
  change(apply: (scene: Scene) => void, merge?: string): void {
    if (!merge || this.lastMerge !== merge || Date.now() - this.lastChange > 800) this.history.record(this.scene);
    this.lastMerge = merge ?? null;
    this.lastChange = Date.now();
    const next = cloneScene(this.scene);
    apply(next);
    this.scene = next;
    this.dirty = true;
  }

  lastMerge: string | null = null;
  lastChange = 0;

  undo(): void {
    const scene = this.history.undo(this.scene);
    if (scene) this.restore(scene);
  }

  redo(): void {
    const scene = this.history.redo(this.scene);
    if (scene) this.restore(scene);
  }

  restore(scene: Scene): void {
    const turned = scene.rotation !== this.scene.rotation || scene.flip !== this.scene.flip;
    this.scene = scene;
    this.selected = null;
    if (turned) this.rebase();
    this.dirty = true;
  }

  rebase(): void {
    this.base = baseOf(this.attrs.source, this.scene);
    this.fit();
  }

  turn(quarters: number): void {
    this.change((scene) => {
      let next = scene;
      for (let i = 0; i < quarters; i++) {
        const quarter = next.rotation === 90 || next.rotation === 270;
        next = turnScene(next, quarter ? this.attrs.source.width : this.attrs.source.height);
      }
      Object.assign(scene, next);
    });
    this.rebase();
  }

  flip(): void {
    this.change((scene) => Object.assign(scene, flipScene(scene, this.base.width)));
    this.rebase();
  }

  setRatio(ratio: number | null): void {
    this.style.ratio = ratio;
    if (ratio === null) return;
    const { width: w, height: h } = this.base;
    const cw = Math.min(w, h * ratio);
    const ch = cw / ratio;
    this.change((s) => (s.crop = { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch }));
  }

  setTool(tool: Tool): void {
    this.finishLabel();
    this.tool = tool;
    this.selected = null;
    this.dirty = true;
    this.fit();
  }

  mountStage(vnode: Mithril.VnodeDOM): void {
    this.stage = vnode.dom as HTMLElement;
    this.canvas = this.stage.querySelector('canvas')!;
    this.canvas.addEventListener('wheel', this.onwheel.bind(this), { passive: false });
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(this.stage);
    this.previousFocus = document.activeElement;
    this.focusRoot();
    this.fit();
    this.loop();
  }

  focusRoot(): void {
    (this.element as HTMLElement | undefined)?.focus({ preventScroll: true });
  }

  /** The part of the picture the stage frames: the crop, except while cropping. */
  viewRect(): Rect {
    return this.tool !== 'crop' && this.scene.crop ? normalize(this.scene.crop) : { x: 0, y: 0, w: this.base.width, h: this.base.height };
  }

  fit(): void {
    if (!this.stage || !this.canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const { clientWidth: cw, clientHeight: ch } = this.stage;
    this.canvas.width = Math.max(1, Math.round(cw * ratio));
    this.canvas.height = Math.max(1, Math.round(ch * ratio));
    this.canvas.style.width = `${cw}px`;
    this.canvas.style.height = `${ch}px`;
    const view = this.viewRect();
    const pad = cw < 500 ? 12 : 40;
    this.scale = Math.min((cw - pad * 2) / view.w, (ch - pad * 2) / view.h, 4);
    this.ox = (cw - view.w * this.scale) / 2 - view.x * this.scale;
    this.oy = (ch - view.h * this.scale) / 2 - view.y * this.scale;
    this.dirty = true;
    m.redraw();
  }

  zoomBy(factor: number, cx = this.stage.clientWidth / 2, cy = this.stage.clientHeight / 2): void {
    const scale = Math.min(8, Math.max(0.05, this.scale * factor));
    this.ox = cx - ((cx - this.ox) * scale) / this.scale;
    this.oy = cy - ((cy - this.oy) * scale) / this.scale;
    this.scale = scale;
    this.dirty = true;
  }

  toScreen(x: number, y: number): [number, number] {
    return [x * this.scale + this.ox, y * this.scale + this.oy];
  }

  toScene(e: { clientX: number; clientY: number }): [number, number] {
    const box = this.canvas.getBoundingClientRect();
    return [(e.clientX - box.left - this.ox) / this.scale, (e.clientY - box.top - this.oy) / this.scale];
  }

  loop(): void {
    if (!this.canvas?.isConnected) return;
    if (this.dirty) {
      this.dirty = false;
      this.paint();
    }
    this.frame = requestAnimationFrame(() => this.loop());
  }

  paint(): void {
    const draft = this.drag?.type === 'draw' ? this.drag.mark : null;
    // A blur draft has to be composed (it reads the pixels under it); anything else is drawn on top.
    compose(this.base, draft?.kind === 'blur' ? [...this.scene.marks, draft] : this.scene.marks, this.composite);

    const ctx = this.canvas.getContext('2d')!;
    const ratio = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(ratio * this.scale, 0, 0, ratio * this.scale, ratio * this.ox, ratio * this.oy);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.composite, 0, 0);
    if (draft && draft.kind !== 'blur') drawMark(ctx, draft);

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const accent = getComputedStyle(this.canvas).getPropertyValue('--primary-color').trim() || '#2f6fde';

    const crop = this.drag?.type === 'crop' ? this.drag.rect : this.scene.crop;
    if (this.tool === 'crop' && crop) this.paintCrop(ctx, normalize(crop), accent);
    else if (this.tool !== 'crop' && this.scene.crop) {
      // Outside the crop is not part of the picture: grey it out like the stage.
      const r = normalize(this.scene.crop);
      const [x, y] = this.toScreen(r.x, r.y);
      ctx.save();
      ctx.fillStyle = getComputedStyle(this.stage).backgroundColor;
      ctx.beginPath();
      ctx.rect(0, 0, this.canvas.width, this.canvas.height);
      ctx.rect(x, y, r.w * this.scale, r.h * this.scale);
      ctx.fill('evenodd');
      ctx.restore();
    }

    const mark = this.selectedMark();
    if (mark) this.paintSelection(ctx, mark, accent);
  }

  paintCrop(ctx: CanvasRenderingContext2D, r: Rect, accent: string): void {
    const [x, y] = this.toScreen(r.x, r.y);
    const w = r.w * this.scale;
    const h = r.h * this.scale;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 22, 0.55)';
    ctx.beginPath();
    ctx.rect(0, 0, this.canvas.width, this.canvas.height);
    ctx.rect(x, y, w, h);
    ctx.fill('evenodd');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.globalAlpha = 0.5;
    for (const f of [1 / 3, 2 / 3]) {
      ctx.beginPath();
      ctx.moveTo(x + w * f, y);
      ctx.lineTo(x + w * f, y + h);
      ctx.moveTo(x, y + h * f);
      ctx.lineTo(x + w, y + h * f);
      ctx.stroke();
    }
    ctx.restore();
    this.handles(ctx, [x, y, x + w, y, x, y + h, x + w, y + h], accent);
  }

  handles(ctx: CanvasRenderingContext2D, points: number[], accent: string): void {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    for (let i = 0; i < points.length; i += 2) {
      ctx.beginPath();
      ctx.arc(points[i], points[i + 1], 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  paintSelection(ctx: CanvasRenderingContext2D, mark: Mark, accent: string): void {
    if (mark.kind === 'arrow') {
      this.handles(ctx, [...this.toScreen(mark.x1, mark.y1), ...this.toScreen(mark.x2, mark.y2)], accent);
      return;
    }
    const box = this.bounds(mark);
    const [x, y] = this.toScreen(box.x, box.y);
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 4, y - 4, box.w * this.scale + 8, box.h * this.scale + 8);
    ctx.restore();
    if (mark.kind === 'frame' || mark.kind === 'cover' || mark.kind === 'blur') {
      const w = box.w * this.scale;
      const h = box.h * this.scale;
      this.handles(ctx, [x, y, x + w, y, x, y + h, x + w, y + h], accent);
    }
  }

  bounds(mark: Mark): Rect {
    switch (mark.kind) {
      case 'arrow':
        return normalize({ x: mark.x1, y: mark.y1, w: mark.x2 - mark.x1, h: mark.y2 - mark.y1 });
      case 'pen': {
        const xs = mark.points.filter((_, i) => i % 2 === 0);
        const ys = mark.points.filter((_, i) => i % 2 === 1);
        const pad = mark.width * (mark.highlighter ? 1.5 : 0.5);
        return {
          x: Math.min(...xs) - pad,
          y: Math.min(...ys) - pad,
          w: Math.max(...xs) - Math.min(...xs) + pad * 2,
          h: Math.max(...ys) - Math.min(...ys) + pad * 2,
        };
      }
      case 'step':
        return { x: mark.x - mark.size / 2, y: mark.y - mark.size / 2, w: mark.size, h: mark.size };
      case 'label':
        return labelBox(this.composite.getContext('2d')!, mark);
      default:
        return normalize(mark);
    }
  }

  /** The topmost mark under a point, with some slack for thin lines and fingers. */
  hit(x: number, y: number): Mark | null {
    const slack = 10 / this.scale;
    for (let i = this.scene.marks.length - 1; i >= 0; i--) {
      const mark = this.scene.marks[i];
      if (mark.kind === 'arrow') {
        const dx = mark.x2 - mark.x1;
        const dy = mark.y2 - mark.y1;
        const k = Math.max(0, Math.min(1, ((x - mark.x1) * dx + (y - mark.y1) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(x - (mark.x1 + k * dx), y - (mark.y1 + k * dy)) <= mark.width + slack) return mark;
        continue;
      }
      const b = this.bounds(mark);
      if (x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack) return mark;
    }
    return null;
  }

  /** Which handle of the selected mark (or the crop) is under a point. */
  handleAt(x: number, y: number, rect: Rect | null, arrow?: Extract<Mark, { kind: 'arrow' }>): number {
    const reach = 14 / this.scale;
    const points = arrow
      ? [arrow.x1, arrow.y1, arrow.x2, arrow.y2]
      : rect
        ? [rect.x, rect.y, rect.x + rect.w, rect.y, rect.x, rect.y + rect.h, rect.x + rect.w, rect.y + rect.h]
        : [];
    for (let i = 0; i < points.length; i += 2) if (Math.hypot(x - points[i], y - points[i + 1]) <= reach) return i / 2;
    return -1;
  }

  onpointerdown(e: PointerEvent): void {
    e.preventDefault();
    this.finishLabel();
    // The control that had focus may be gone from the panel by now; shortcuts must keep working.
    if (!this.element.contains(document.activeElement) || document.activeElement === document.body) this.focusRoot();
    this.hinted = true;
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size === 2) {
      // A second finger: the gesture becomes a pinch, and whatever the first one started is dropped.
      this.drag = null;
      const [a, b] = [...this.pointers.values()];
      const box = this.canvas.getBoundingClientRect();
      this.pinch = {
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        scale: this.scale,
        cx: (a.x + b.x) / 2 - box.left,
        cy: (a.y + b.y) / 2 - box.top,
        ox: this.ox,
        oy: this.oy,
      };
      this.dirty = true;
      return;
    }

    const [x, y] = this.toScene(e);

    if (this.space || e.button === 1) {
      this.drag = { type: 'pan', x: e.clientX, y: e.clientY, ox: this.ox, oy: this.oy };
      return;
    }

    if (this.tool === 'crop') return this.startCrop(x, y, e);

    const selected = this.selectedMark();
    if (selected) {
      const handle = this.handleAt(
        x,
        y,
        selected.kind === 'frame' || selected.kind === 'cover' || selected.kind === 'blur' ? normalize(selected) : null,
        selected.kind === 'arrow' ? selected : undefined
      );
      if (handle >= 0) {
        this.drag = { type: 'handle', id: selected.id, handle, moved: false };
        return;
      }
    }

    const target = this.hit(x, y);
    if (this.tool === 'select' || (target && target.id === this.selected)) {
      if (target) {
        this.selected = target.id;
        this.drag = { type: 'move', id: target.id, x, y, moved: false };
        if (target.kind === 'label' && e.detail > 1) this.editingLabel = target.id;
      } else {
        this.selected = null;
        this.drag = { type: 'pan', x: e.clientX, y: e.clientY, ox: this.ox, oy: this.oy };
      }
      this.dirty = true;
      m.redraw();
      return;
    }

    this.selected = null;
    this.startDraw(x, y);
  }

  startCrop(x: number, y: number, e: PointerEvent): void {
    const crop = this.scene.crop ? normalize(this.scene.crop) : null;
    const handle = this.handleAt(x, y, crop);
    if (crop && handle >= 0) {
      const ax = handle % 2 === 0 ? crop.x + crop.w : crop.x;
      const ay = handle < 2 ? crop.y + crop.h : crop.y;
      this.drag = { type: 'crop', rect: crop, anchor: [ax, ay], x, y, moving: false };
    } else if (crop && x > crop.x && x < crop.x + crop.w && y > crop.y && y < crop.y + crop.h) {
      this.drag = { type: 'crop', rect: crop, anchor: null, x, y, moving: true };
    } else {
      this.drag = { type: 'crop', rect: { x, y, w: 0, h: 0 }, anchor: [x, y], x, y, moving: false };
    }
    if (e.button !== 0 && e.pointerType === 'mouse') this.drag = null;
  }

  startDraw(x: number, y: number): void {
    const id = this.nextId++;
    const s = this.style;
    const width = s.thickness * this.unit;
    const tool = this.tool;

    if (tool === 'step') {
      const n = Math.max(0, ...this.scene.marks.map((other) => (other.kind === 'step' ? other.n : 0))) + 1;
      this.change((scene) => scene.marks.push({ id, kind: 'step', x, y, n, color: s.color, size: this.sizeFor('step', s.size), square: s.square }));
      this.selected = id;
      this.drag = { type: 'move', id, x, y, moved: true };
      return;
    }

    if (tool === 'label') {
      this.change((scene) =>
        scene.marks.push({ id, kind: 'label', x, y, text: '', color: s.color, size: this.sizeFor('label', s.size), background: s.background })
      );
      this.selected = id;
      this.editingLabel = id;
      m.redraw();
      return;
    }

    const rect = { x, y, w: 0, h: 0 };
    const mark: Mark | null =
      tool === 'arrow'
        ? { id, kind: 'arrow', x1: x, y1: y, x2: x, y2: y, color: s.color, width, dash: s.dash, heads: s.heads }
        : tool === 'frame'
          ? { id, kind: 'frame', ...rect, color: s.color, width, dash: s.dash, filled: s.filled }
          : tool === 'cover'
            ? { id, kind: 'cover', ...rect, color: s.color }
            : tool === 'blur'
              ? { id, kind: 'blur', ...rect, strength: s.strength * this.unit, pixelate: s.pixelate }
              : tool === 'pen'
                ? { id, kind: 'pen', points: [x, y], color: s.color, width, highlighter: s.highlighter }
                : null;

    if (mark) this.drag = { type: 'draw', mark, x, y };
  }

  onpointermove(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const box = this.canvas.getBoundingClientRect();
      const p = this.pinch;
      const scale = Math.min(8, Math.max(0.05, (p.scale * Math.hypot(a.x - b.x, a.y - b.y)) / (p.distance || 1)));
      const cx = (a.x + b.x) / 2 - box.left;
      const cy = (a.y + b.y) / 2 - box.top;
      this.scale = scale;
      this.ox = cx - ((p.cx - p.ox) * scale) / p.scale;
      this.oy = cy - ((p.cy - p.oy) * scale) / p.scale;
      this.dirty = true;
      m.redraw();
      return;
    }

    const drag = this.drag;
    if (!drag) return;
    const [x, y] = this.toScene(e);

    switch (drag.type) {
      case 'pan':
        this.ox = drag.ox + e.clientX - drag.x;
        this.oy = drag.oy + e.clientY - drag.y;
        break;

      case 'draw': {
        const mark = drag.mark;
        if (mark.kind === 'arrow') {
          mark.x2 = x;
          mark.y2 = y;
        } else if (mark.kind === 'pen') {
          mark.points.push(x, y);
        } else if (mark.kind === 'frame' || mark.kind === 'cover' || mark.kind === 'blur') {
          let w = x - drag.x;
          let h = y - drag.y;
          if (e.shiftKey) w = h = Math.sign(w || 1) * Math.max(Math.abs(w), Math.abs(h));
          Object.assign(mark, { w, h });
        }
        break;
      }

      case 'move': {
        const dx = x - drag.x;
        const dy = y - drag.y;
        if (!drag.moved) this.history.record(this.scene);
        drag.moved = true;
        drag.x = x;
        drag.y = y;
        this.scene.marks = this.scene.marks.map((other) => (other.id === drag.id ? moveMark(other, dx, dy) : other));
        break;
      }

      case 'handle': {
        if (!drag.moved) this.history.record(this.scene);
        drag.moved = true;
        this.scene.marks = this.scene.marks.map((other) => (other.id === drag.id ? resizeMark(other, drag.handle, x, y) : other));
        break;
      }

      case 'crop': {
        const { width: W, height: H } = this.base;
        if (drag.moving) {
          const r = drag.rect;
          drag.rect = { ...r, x: clamp(r.x + x - drag.x, 0, W - r.w), y: clamp(r.y + y - drag.y, 0, H - r.h) };
          drag.x = x;
          drag.y = y;
        } else if (drag.anchor) {
          const [ax, ay] = drag.anchor;
          let w = clamp(x, 0, W) - ax;
          let h = clamp(y, 0, H) - ay;
          if (this.style.ratio) h = (Math.sign(h || 1) * Math.abs(w)) / this.style.ratio;
          drag.rect = normalize({ x: ax, y: ay, w, h });
          drag.rect = {
            x: clamp(drag.rect.x, 0, W),
            y: clamp(drag.rect.y, 0, H),
            w: Math.min(drag.rect.w, W - drag.rect.x),
            h: Math.min(drag.rect.h, H - drag.rect.y),
          };
        }
        break;
      }
    }

    this.dirty = true;
  }

  onpointerup(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      return;
    }

    const drag = this.drag;
    this.drag = null;
    if (!drag) return;

    if (drag.type === 'draw') {
      const mark = drag.mark;
      const big = mark.kind === 'pen' ? mark.points.length > 4 : Math.hypot(...sizeOf(mark)) * this.scale > 6;
      if (big) {
        const finished = mark.kind === 'arrow' || mark.kind === 'pen' ? mark : ({ ...mark, ...normalize(mark as Rect) } as Mark);
        this.change((scene) => scene.marks.push(finished));
        this.selected = mark.id;
      }
    }

    if (drag.type === 'crop') {
      const r = drag.rect;
      if (r.w * this.scale > 8 && r.h * this.scale > 8) this.change((scene) => (scene.crop = r));
    }

    this.dirty = true;
    m.redraw();
  }

  onwheel(e: WheelEvent): void {
    e.preventDefault();
    const box = this.canvas.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) this.zoomBy(Math.exp(-e.deltaY / 300), e.clientX - box.left, e.clientY - box.top);
    else {
      this.ox -= e.deltaX;
      this.oy -= e.deltaY;
      this.dirty = true;
    }
    m.redraw();
  }

  onkeydown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement;
    if (target.matches('input, textarea, select')) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();

    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (mod && key === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }
    if (mod) return;

    if (e.key === ' ') {
      e.preventDefault();
      this.space = true;
      return;
    }

    const selected = this.selectedMark();
    if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      this.change((scene) => (scene.marks = scene.marks.filter((other) => other.id !== selected.id)));
      this.selected = null;
      return;
    }

    const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (selected && nudge) {
      e.preventDefault();
      const step = (e.shiftKey ? 10 : 1) / this.scale;
      this.change(
        (scene) => (scene.marks = scene.marks.map((other) => (other.id === selected.id ? moveMark(other, nudge[0] * step, nudge[1] * step) : other))),
        'nudge'
      );
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.selected !== null) this.selected = null;
      else this.cancel();
      this.dirty = true;
      return;
    }

    const tool = TOOLS.find(([, , shortcut]) => shortcut === key);
    if (tool && !e.altKey) {
      e.preventDefault();
      this.setTool(tool[0]);
    }
  }

  onkeyup(e: KeyboardEvent): void {
    if (e.key === ' ') this.space = false;
  }

  cancel(): void {
    if (this.history.canUndo && !confirm(extractText(t('ernestdefoe-redline.forum.editor.discard_confirmation')))) return;
    this.close(null);
  }

  done(): void {
    this.finishLabel();
    this.close(this.scene);
  }

  close(scene: Scene | null): void {
    cancelAnimationFrame(this.frame);
    (this.previousFocus as HTMLElement | null)?.focus?.({ preventScroll: true });
    this.attrs.onDone(scene, scene ? this.base : null);
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function sizeOf(mark: Mark): [number, number] {
  if (mark.kind === 'arrow') return [mark.x2 - mark.x1, mark.y2 - mark.y1];
  if ('w' in mark) return [mark.w, mark.h];
  return [0, 0];
}

function moveMark(mark: Mark, dx: number, dy: number): Mark {
  switch (mark.kind) {
    case 'arrow':
      return { ...mark, x1: mark.x1 + dx, y1: mark.y1 + dy, x2: mark.x2 + dx, y2: mark.y2 + dy };
    case 'pen':
      return { ...mark, points: mark.points.map((v, i) => v + (i % 2 === 0 ? dx : dy)) };
    default:
      return { ...mark, x: mark.x + dx, y: mark.y + dy };
  }
}

/** A corner (0 top left, 1 top right, 2 bottom left, 3 bottom right) or an arrow end, dragged to x, y. */
function resizeMark(mark: Mark, handle: number, x: number, y: number): Mark {
  if (mark.kind === 'arrow') return handle === 0 ? { ...mark, x1: x, y1: y } : { ...mark, x2: x, y2: y };
  if (!('w' in mark)) return mark;
  const r = normalize(mark);
  const left = handle % 2 === 0 ? x : r.x;
  const right = handle % 2 === 0 ? r.x + r.w : x;
  const top = handle < 2 ? y : r.y;
  const bottom = handle < 2 ? r.y + r.h : y;
  return { ...mark, ...normalize({ x: left, y: top, w: right - left, h: bottom - top }) };
}
