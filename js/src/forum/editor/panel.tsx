import app from 'flarum/forum/app';
import Icon from 'flarum/common/components/Icon';
import extractText from 'flarum/common/utils/extractText';
import type Mithril from 'mithril';
import type Editor from './Editor';
import { COLOR_LABELS, HINTS, OPTION_LABELS, TOOL_LABELS } from './labels';
import { COLORS, RATIOS, type Style } from './options';
import type { Scene } from './scene';

const t = (key: string, params: Record<string, any> = {}) => app.translator.trans(key, params);

/** The settings beside the picture: for the selected mark, or for the next one the tool draws. */
export default function panel(ed: Editor): Mithril.Children {
  const mark = ed.selectedMark();
  const kind = mark?.kind ?? ed.tool;
  const has = (...kinds: string[]) => kinds.includes(kind);
  const title = TOOL_LABELS[mark ? (mark.kind === 'pen' && mark.highlighter ? 'highlighter' : mark.kind) : ed.tool];

  return [
    <h3 className="Redline-panelTitle">{t(title)}</h3>,
    has('arrow', 'frame', 'cover', 'pen', 'step', 'label') ? colors(ed) : null,
    has('arrow', 'frame', 'pen') ? range(ed, 'thickness', t('ernestdefoe-redline.forum.editor.thickness'), 1, 16, (v) => `${v}`) : null,
    has('blur') ? range(ed, 'strength', t('ernestdefoe-redline.forum.editor.strength'), 3, 24, (v) => `${Math.round((v / 24) * 100)}%`) : null,
    has('arrow', 'frame') ? segmented(ed, 'dash', t('ernestdefoe-redline.forum.editor.line'), ['solid', 'dashed', 'dotted']) : null,
    has('arrow') ? segmented(ed, 'heads', t('ernestdefoe-redline.forum.editor.heads'), ['end', 'both', 'none']) : null,
    has('frame') ? segmented(ed, 'filled', t('ernestdefoe-redline.forum.editor.frame_style'), [false, true], ['outline', 'filled']) : null,
    has('blur') ? segmented(ed, 'pixelate', t('ernestdefoe-redline.forum.editor.effect'), [false, true], ['blur', 'pixelate']) : null,
    has('pen') ? segmented(ed, 'highlighter', t('ernestdefoe-redline.forum.editor.pen_kind'), [false, true], ['pen', 'highlighter']) : null,
    has('step') ? segmented(ed, 'square', t('ernestdefoe-redline.forum.editor.shape'), [false, true], ['circle', 'square']) : null,
    has('label') ? segmented(ed, 'background', t('ernestdefoe-redline.forum.editor.background'), ['filled', 'outline', 'none']) : null,
    has('step', 'label') ? segmented(ed, 'size', t('ernestdefoe-redline.forum.editor.size'), ['s', 'm', 'l']) : null,
    kind === 'crop' ? cropControls(ed) : null,
    hint(ed, kind),
    finishSection(ed),
  ];
}

function colors(ed: Editor): Mithril.Children {
  const current = ed.shown('color');
  return (
    <div className="Redline-field">
      <span className="Redline-label">{t('ernestdefoe-redline.forum.editor.color')}</span>
      <div className="Redline-swatches" role="radiogroup" aria-label={extractText(t('ernestdefoe-redline.forum.editor.color'))}>
        {COLORS.map(([name, hex]) => swatch(t(COLOR_LABELS[name]), hex, current === hex, () => ed.setStyle('color', hex)))}
      </div>
    </div>
  );
}

function swatch(label: Mithril.Children, hex: string | null, active: boolean, pick: () => void): Mithril.Children {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active ? 'true' : 'false'}
      aria-label={label}
      className={'Redline-swatch' + (hex === null ? ' Redline-swatch--none' : '') + (active ? ' is-active' : '')}
      style={hex === null ? undefined : { '--swatch': hex }}
      onclick={pick}
    />
  );
}

/** The blur tool's warning, with a way straight to Cover; plain notes for the others. */
function hint(ed: Editor, kind: string): Mithril.Children {
  const key = HINTS[kind];
  if (!key) return null;
  if (kind !== 'blur') return <p className="Redline-note">{t(key, { number: ed.nextStep() })}</p>;

  return (
    <div className="Redline-note Redline-note--warning" role="note">
      <Icon name="fas fa-triangle-exclamation" />
      <span>
        {t(key)}{' '}
        <button type="button" className="Button Button--link" onclick={() => ed.setTool('cover')}>
          {t('ernestdefoe-redline.forum.editor.use_cover')}
        </button>
      </span>
    </div>
  );
}

function range(ed: Editor, key: 'thickness' | 'strength', label: Mithril.Children, min: number, max: number, format: (v: number) => string) {
  const value = ed.shown(key);
  return slider(`Redline-${key}`, label, format(value), min, max, value, (v) => ed.setStyle(key, v));
}

function slider(id: string, label: Mithril.Children, shown: string, min: number, max: number, value: number, set: (v: number) => void) {
  return (
    <div className="Redline-field">
      <label className="Redline-label" for={id}>
        {label}
        <span>{shown}</span>
      </label>
      <input id={id} type="range" min={min} max={max} value={value} oninput={(e: InputEvent) => set(Number((e.target as HTMLInputElement).value))} />
    </div>
  );
}

function segmented<K extends keyof Style>(ed: Editor, key: K, label: Mithril.Children, values: Array<Style[K]>, names?: string[]) {
  const current = key === 'size' ? ed.sizeOfSelected() : ed.shown(key);
  const options = values.map((value, i) => ({
    label: t(OPTION_LABELS[names ? names[i] : String(value)]),
    active: current === value,
    pick: () => ed.setStyle(key, value),
  }));
  return choice(label, options);
}

function choice(label: Mithril.Children, options: Array<{ label: Mithril.Children; active: boolean; pick: () => void }>): Mithril.Children {
  return (
    <div className="Redline-field">
      <span className="Redline-label">{label}</span>
      <div className="Redline-segmented" role="radiogroup" aria-label={extractText(label)}>
        {options.map((option) => (
          <button
            type="button"
            role="radio"
            aria-checked={option.active ? 'true' : 'false'}
            className={option.active ? 'is-active' : ''}
            onclick={option.pick}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function cropControls(ed: Editor): Mithril.Children {
  const ratios = RATIOS.map(([name, ratio]) => ({ label: t(OPTION_LABELS[name]), active: ed.style.ratio === ratio, pick: () => ed.setRatio(ratio) }));

  return [
    choice(t('ernestdefoe-redline.forum.editor.crop_shape'), ratios),
    <div className="Redline-field">
      <span className="Redline-label">{t('ernestdefoe-redline.forum.editor.turn')}</span>
      <div className="Redline-buttons">
        <button type="button" className="Button" onclick={() => ed.turn(3)}>
          <Icon name="fas fa-rotate-left" /> {t('ernestdefoe-redline.forum.editor.options.left')}
        </button>
        <button type="button" className="Button" onclick={() => ed.turn(1)}>
          <Icon name="fas fa-rotate-right" /> {t('ernestdefoe-redline.forum.editor.options.right')}
        </button>
        <button type="button" className="Button" onclick={() => ed.flip()}>
          <Icon name="fas fa-left-right" /> {t('ernestdefoe-redline.forum.editor.options.flip')}
        </button>
      </div>
    </div>,
    ed.scene.crop ? (
      <button type="button" className="Button Button--link" onclick={() => ed.change((s) => (s.crop = null))}>
        {t('ernestdefoe-redline.forum.editor.crop_reset')}
      </button>
    ) : null,
  ];
}

function finishSection(ed: Editor): Mithril.Children {
  return (
    <div className="Redline-finish">
      <button
        type="button"
        className="Button Redline-finishToggle"
        aria-expanded={ed.finishOpen ? 'true' : 'false'}
        onclick={() => (ed.finishOpen = !ed.finishOpen)}
      >
        {t('ernestdefoe-redline.forum.editor.finish.toggle')}
        <Icon name={ed.finishOpen ? 'fas fa-chevron-up' : 'fas fa-chevron-down'} />
      </button>
      {ed.finishOpen ? finishControls(ed) : null}
      <p className="Redline-privacy">{t('ernestdefoe-redline.forum.editor.privacy')}</p>
    </div>
  );
}

/** A row of colours for the whole picture's border or background ("none" offered for the background). */
function finishColors(ed: Editor, key: 'borderColor' | 'background', label: string): Mithril.Children {
  const finish = ed.scene.finish;
  const set = (patch: Partial<Scene['finish']>) => ed.change((s) => Object.assign(s.finish, patch), 'finish');
  const none = t('ernestdefoe-redline.forum.editor.finish.none');
  return (
    <div className="Redline-swatches" role="radiogroup" aria-label={extractText(t(label))}>
      {key === 'background' ? swatch(none, null, finish.background === null, () => set({ background: null })) : null}
      {COLORS.map(([name, hex]) => swatch(t(COLOR_LABELS[name]), hex, finish[key] === hex, () => set({ [key]: hex })))}
    </div>
  );
}

/** Border, corners, opacity and background for the whole picture. Sliders fold into one undo step. */
function finishControls(ed: Editor): Mithril.Children {
  const { border, radius, opacity } = ed.scene.finish;
  const set = (patch: Partial<Scene['finish']>) => ed.change((s) => Object.assign(s.finish, patch), 'finish');
  const units = (v: number) => Math.round(v / ed.unit);
  const pixels = (v: number) => Math.round(v * ed.unit);

  return (
    <div className="Redline-finishBody">
      {slider('Redline-border', t('ernestdefoe-redline.forum.editor.finish.border'), `${units(border)}`, 0, 24, units(border), (v) =>
        set({ border: pixels(v) })
      )}
      {border > 0 ? finishColors(ed, 'borderColor', 'ernestdefoe-redline.forum.editor.finish.border_color') : null}
      {slider('Redline-radius', t('ernestdefoe-redline.forum.editor.finish.radius'), `${units(radius)}`, 0, 40, units(radius), (v) =>
        set({ radius: pixels(v) })
      )}
      {slider(
        'Redline-opacity',
        t('ernestdefoe-redline.forum.editor.finish.opacity'),
        `${Math.round(opacity * 100)}%`,
        20,
        100,
        Math.round(opacity * 100),
        (v) => set({ opacity: v / 100 })
      )}
      <div className="Redline-field">
        <span className="Redline-label">{t('ernestdefoe-redline.forum.editor.finish.background')}</span>
        {finishColors(ed, 'background', 'ernestdefoe-redline.forum.editor.finish.background')}
      </div>
    </div>
  );
}
