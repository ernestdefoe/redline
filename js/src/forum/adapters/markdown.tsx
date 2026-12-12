import app from 'flarum/forum/app';
import Component, { type ComponentAttrs } from 'flarum/common/Component';
import Button from 'flarum/common/components/Button';
import Tooltip from 'flarum/common/components/Tooltip';
import type EditorDriverInterface from 'flarum/common/utils/EditorDriverInterface';
import type Mithril from 'mithril';
import load, { failed } from '../load';
import { isOwnUpload, rewrite, tokenAt, type ImageToken } from '../tokens';

type Driver = EditorDriverInterface & { el: HTMLTextAreaElement };

interface Attrs extends ComponentAttrs {
  /** The composer: its editor driver is built after the toolbar first renders. */
  composer: { editor?: unknown };
}

export function filesBase(): string {
  return app.forum.attribute<string>('baseUrl') + '/assets/files/';
}

/**
 * "Edit image" in the Markdown toolbar. It lights up while the caret is inside a picture's text,
 * and swaps that text for the edited picture's: one change, so the browser's undo takes it back.
 */
export default class MarkdownButton extends Component<Attrs> {
  token: ImageToken | null = null;
  busy = false;
  driver: Driver | null = null;
  private watch = () => this.check();

  oncreate(vnode: Mithril.VnodeDOM<Attrs, this>) {
    super.oncreate(vnode);
    document.addEventListener('selectionchange', this.watch);
    // The driver exists once the TextEditor has been created, just after this.
    requestAnimationFrame(() => this.check());
  }

  onremove(vnode: Mithril.VnodeDOM<Attrs, this>) {
    super.onremove(vnode);
    document.removeEventListener('selectionchange', this.watch);
    this.driver?.el.removeEventListener('input', this.watch);
  }

  /** Core's textarea driver, or null under Rich Text and Scribe (they get the button over the picture). */
  resolve(): Driver | null {
    const driver = this.attrs.composer.editor as Driver | undefined;
    if (!driver || !(driver.el instanceof HTMLTextAreaElement)) return null;
    if (driver !== this.driver) {
      this.driver?.el.removeEventListener('input', this.watch);
      driver.el.addEventListener('input', this.watch);
      this.driver = driver;
      m.redraw();
    }
    return driver;
  }

  check(): void {
    const driver = this.resolve();
    if (!driver) return;
    const el = driver.el;
    const token = tokenAt(el.value, el.selectionStart, el.selectionEnd);
    const next = token && isOwnUpload(token, filesBase()) ? token : null;
    if (next?.text !== this.token?.text || next?.start !== this.token?.start) {
      this.token = next;
      m.redraw();
    }
  }

  view() {
    if (!this.driver) return null;
    const label = app.translator.trans('ernestdefoe-redline.forum.composer.edit_image');

    return (
      <Tooltip text={this.token ? label : app.translator.trans('ernestdefoe-redline.forum.composer.edit_image_hint')}>
        <Button
          className="Button Button--icon Button--link RedlineMarkdownButton"
          icon="fas fa-pen-ruler"
          aria-label={label}
          disabled={!this.token}
          loading={this.busy}
          onclick={() => this.edit()}
        />
      </Tooltip>
    );
  }

  async edit(): Promise<void> {
    const token = this.token;
    if (!token || this.busy) return;
    this.busy = true;
    m.redraw();

    try {
      const flow = await load();
      const edited = await flow.editUpload(token.url, token.uuid);
      const driver = this.driver;
      // The draft may have changed while the editor was open: only swap the picture if it is still there.
      if (edited && driver && driver.el.value.slice(token.start, token.end) === token.text) {
        driver.insertBetween(token.start, token.end, rewrite(token, edited), false);
      }
    } catch (error) {
      failed(error);
    } finally {
      this.busy = false;
      this.check();
      m.redraw();
    }
  }
}
