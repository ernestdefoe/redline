import app from 'flarum/forum/app';
import Component, { type ComponentAttrs } from 'flarum/common/Component';
import Icon from 'flarum/common/components/Icon';
import extractText from 'flarum/common/utils/extractText';
import type Mithril from 'mithril';
import { moveMark } from './geometry';
import { pointerDown, pointerMove, pointerUp, wheel } from './gestures';
import { TOOL_LABELS } from './labels';
import { defaultStyle, SIZES, TOOLS, type Size, type Style, type Tool } from './options';
import { paintOverlay } from './overlay';
import panel from './panel';
import { baseOf, compose, drawMark, surface, type Surface } from './render';
import { cloneScene, emptyScene, flipScene, History, normalize, turnScene, type Mark, type Rect, type Scene } from './scene';
import type { Drag, Pinch, Stage } from './stage';

export interface EditorAttrs extends ComponentAttrs {
  source: ImageBitmap;
  name: string;
  primary: string;
  onDone: (scene: Scene | null, base: Surface | null) => void;
}

const t = (key: string, params: Record<string, any> = {}) => app.translator.trans(key, params);
const NARROW = '(max-width: 767px)';

/**
 * The editor: a full-window dialog over the composer. The scene is drawn at the picture's own
 * size on `composite` and shown scaled on the stage; export (render.flatten) redraws it once more
 * at full size, so what is saved never depends on the zoom. Pointer handling is in ./gestures,
 * the settings panel in ./panel, the selection and crop frame in ./overlay.
 */
export default class Editor extends Component<EditorAttrs> implements Stage {
  scene: Scene = emptyScene();
  history = new History();
  tool: Tool = 'arrow';
  selected: number | null = null;
  style: Style = defaultStyle();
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
  /** Image pixels per "point" of thickness and size, so marks look alike on small and huge pictures. */
  unit = 1;
  nextId = 1;
  dirty = true;
  frame = 0;
  space = false;
  drag: Drag | null = null;
  pointers = new Map<number, { x: number; y: number }>();
  pinch: Pinch | null = null;
  accent = '#2f6fde';
  stageColor = '#e8ebf0';
  narrow = window.matchMedia(NARROW);
  lastMerge: string | null = null;
  lastChange = 0;
  private resize?: ResizeObserver;
  private previousFocus: Element | null = null;
  private redrawOnResize = () => m.redraw();

  oninit(vnode: Mithril.Vnode<EditorAttrs, this>) {
    super.oninit(vnode);
    this.base = baseOf(this.attrs.source, this.scene);
    this.composite = surface(this.base.width, this.base.height);
    this.unit = Math.max(1, Math.min(this.base.width, this.base.height) / 500);
    this.narrow.addEventListener('change', this.redrawOnResize);
  }

  onremove(vnode: Mithril.VnodeDOM<EditorAttrs, this>) {
    super.onremove(vnode);
    this.narrow.removeEventListener('change', this.redrawOnResize);
    this.resize?.disconnect();
  }

  view() {
    return (
      <div
        className="Redline"
        role="dialog"
        aria-modal="true"
        aria-label={t('ernestdefoe-redline.forum.editor.title')}
        tabindex="-1"
        onkeydown={this.onkeydown.bind(this)}
        onkeyup={(e: KeyboardEvent) => {
          if (e.key === ' ') this.space = false;
        }}
      >
        {this.bar()}
        {this.tools()}
        {this.stageView()}
        {this.zoomBar()}
        <aside className="Redline-panel" aria-label={t('ernestdefoe-redline.forum.editor.settings')}>
          {panel(this)}
        </aside>
      </div>
    );
  }

  bar(): Mithril.Children {
    const narrow = this.narrow.matches;
    const cancel = t('ernestdefoe-redline.forum.editor.cancel');
    return (
      <header className="Redline-bar">
        {narrow ? (
          <button type="button" className="Button Button--link Redline-cancel" onclick={() => this.cancel()}>
            {cancel}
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
              {cancel}
            </button>
          )}
          <button type="button" className="Button Button--primary" onclick={() => this.done()}>
            {narrow ? t('ernestdefoe-redline.forum.editor.done_short') : this.attrs.primary}
          </button>
        </div>
      </header>
    );
  }

  tools(): Mithril.Children {
    return (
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
    );
  }

  stageView(): Mithril.Children {
    const panning = this.space || this.drag?.type === 'pan';
    return (
      <div className="Redline-stage" oncreate={this.mountStage.bind(this)}>
        <canvas
          className={`Redline-canvas Redline-canvas--${this.tool}${panning ? ' is-panning' : ''}`}
          onpointerdown={(e: PointerEvent) => pointerDown(this, e)}
          onpointermove={(e: PointerEvent) => pointerMove(this, e)}
          onpointerup={(e: PointerEvent) => pointerUp(this, e)}
          onpointercancel={(e: PointerEvent) => pointerUp(this, e)}
          aria-label={t('ernestdefoe-redline.forum.editor.canvas')}
          role="img"
        />
        {this.labelInput()}
        {this.hinted ? null : (
          <p className="Redline-hint">
            {this.narrow.matches ? t('ernestdefoe-redline.forum.editor.hint_touch') : t('ernestdefoe-redline.forum.editor.hint_pointer')}
          </p>
        )}
      </div>
    );
  }

  zoomBar(): Mithril.Children {
    return (
      <div className="Redline-zoom">
        {this.narrow.matches ? this.historyButtons() : null}
        {this.iconButton('fas fa-minus', 'ernestdefoe-redline.forum.editor.zoom_out', () => this.zoomBy(1 / 1.25))}
        <output className="Redline-zoomValue">{Math.round(this.scale * 100)}%</output>
        {this.iconButton('fas fa-plus', 'ernestdefoe-redline.forum.editor.zoom_in', () => this.zoomBy(1.25))}
        <button type="button" className="Button" onclick={() => this.fit()}>
          {t('ernestdefoe-redline.forum.editor.fit')}
        </button>
      </div>
    );
  }

  historyButtons(): Mithril.Children {
    return (
      <div className="Redline-history">
        {this.iconButton('fas fa-rotate-left', 'ernestdefoe-redline.forum.editor.undo', () => this.undo(), !this.history.canUndo)}
        {this.iconButton('fas fa-rotate-right', 'ernestdefoe-redline.forum.editor.redo', () => this.redo(), !this.history.canRedo)}
      </div>
    );
  }

  iconButton(name: string, label: string, onclick: () => void, disabled = false): Mithril.Children {
    const text = extractText(t(label));
    return (
      <button type="button" className="Button Button--icon" aria-label={text} title={text} disabled={disabled} onclick={onclick}>
        <Icon name={name} />
      </button>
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

  selectedMark(): Mark | null {
    return this.scene.marks.find((mark) => mark.id === this.selected) ?? null;
  }

  nextStep(): number {
    return Math.max(0, ...this.scene.marks.map((other) => (other.kind === 'step' ? other.n : 0))) + 1;
  }

  /** A context to measure label text with (the composite's: the size it is drawn at). */
  measure(): CanvasRenderingContext2D {
    return this.composite.getContext('2d')!;
  }

  /** The style a control shows: the selected mark's, or what the next mark will get. */
  shown<K extends keyof Style>(key: K): Style[K] {
    const mark = this.selectedMark() as Record<string, unknown> | null;
    if (!mark) return this.style[key];
    const scaled = (v: unknown) => (typeof v === 'number' ? Math.round(v / this.unit) : undefined);
    const value = key === 'thickness' ? scaled(mark.width) : key === 'strength' ? scaled(mark.strength) : mark[key];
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

    if (Object.keys(patch).length) this.updateMark(mark.id, (other) => ({ ...other, ...patch }) as Mark);
  }

  updateMark(id: number, update: (mark: Mark) => Mark, merge?: string): void {
    this.change((scene) => (scene.marks = scene.marks.map((other) => (other.id === id ? update(other) : other))), merge);
  }

  sizeOfSelected(): Size {
    const mark = this.selectedMark();
    if (!mark || (mark.kind !== 'step' && mark.kind !== 'label')) return this.style.size;
    const ratio = mark.size / this.sizeFor(mark.kind, 'm');
    return ratio < 0.85 ? 's' : ratio > 1.2 ? 'l' : 'm';
  }

  sizeFor(kind: 'step' | 'label', size: Size): number {
    return Math.round((kind === 'step' ? 30 : 20) * this.unit * SIZES[size]);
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
    this.canvas.addEventListener('wheel', (e) => wheel(this, e), { passive: false });
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(this.stage);
    this.previousFocus = document.activeElement;
    this.focusRoot();
    this.fit();
    this.loop();
  }

  root(): HTMLElement {
    return this.element as HTMLElement;
  }

  redraw(): void {
    m.redraw();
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
    // Read once here (theme and scheme don't change while the editor is open), not every frame.
    this.accent = getComputedStyle(this.canvas).getPropertyValue('--primary-color').trim() || this.accent;
    this.stageColor = getComputedStyle(this.stage).backgroundColor;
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
    paintOverlay(this, ctx);
  }

  onkeydown(e: KeyboardEvent): void {
    if ((e.target as HTMLElement).matches('input, textarea, select')) return;
    const key = e.key.toLowerCase();

    if (e.metaKey || e.ctrlKey) {
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) this.redo();
      else this.undo();
      return;
    }

    const handled = this.editKey(e) || this.toolKey(e, key);
    if (handled) e.preventDefault();
  }

  /** Space (pan), Delete, arrow-key nudges and Escape. */
  editKey(e: KeyboardEvent): boolean {
    const selected = this.selectedMark();
    const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];

    if (e.key === ' ') this.space = true;
    else if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
      this.change((scene) => (scene.marks = scene.marks.filter((other) => other.id !== selected.id)));
      this.selected = null;
    } else if (selected && nudge) {
      const step = (e.shiftKey ? 10 : 1) / this.scale;
      this.updateMark(selected.id, (mark) => moveMark(mark, nudge[0] * step, nudge[1] * step), 'nudge');
    } else if (e.key === 'Escape') {
      if (this.selected !== null) this.selected = null;
      else this.cancel();
      this.dirty = true;
    } else return false;

    return true;
  }

  toolKey(e: KeyboardEvent, key: string): boolean {
    const tool = TOOLS.find(([, , shortcut]) => shortcut === key);
    if (!tool || e.altKey) return false;
    this.setTool(tool[0]);
    return true;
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
