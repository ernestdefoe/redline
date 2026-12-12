import app from 'flarum/forum/app';
import load, { failed } from '../load';
import { isOwnUpload, rewrite, tokenAt } from '../tokens';
import { filesBase } from './markdown';

/** The little of TipTap this needs, so the forum bundle never imports it. */
interface PmNode {
  type: { name: string };
  attrs: Record<string, any>;
}

interface TiptapEditor {
  state: { selection: { from: number; node?: PmNode }; doc: { nodeAt(pos: number): PmNode | null } };
  view: { nodeDOM(pos: number): Node | null; dom: HTMLElement };
  isDestroyed: boolean;
  on(event: string, fn: () => void): void;
  off(event: string, fn: () => void): void;
  chain(): any;
}

interface Picture {
  pos: number;
  node: PmNode;
  url: string;
  uuid: string | null;
}

/**
 * The selected picture in a ProseMirror editor, when it is one of the forum's own uploads.
 *
 *   image           TipTap's image (Scribe, and Rich Text's `![]()`): the address is `src`
 *   fofUploadImage  Rich Text's fof/upload tag: the whole tag is in `bbcode`
 */
function pictureIn(editor: TiptapEditor): Picture | null {
  const { from, node } = editor.state.selection;
  if (!node) return null;

  if (node.type.name === 'image' && typeof node.attrs.src === 'string') {
    const picture = { pos: from, node, url: node.attrs.src, uuid: null };
    return isOwnUpload(picture, filesBase()) ? picture : null;
  }

  if (node.type.name === 'fofUploadImage' && typeof node.attrs.bbcode === 'string') {
    const token = tokenAt(node.attrs.bbcode, 0);
    return token ? { pos: from, node, url: token.url, uuid: token.uuid } : null;
  }

  return null;
}

/**
 * "Edit image" for Scribe and Rich Text: a small button over the selected picture, the same in
 * both. The edited picture goes back into the same node in one transaction, so undo is one step
 * and the picture stays selected.
 */
export class PictureChip {
  private editor: TiptapEditor | null = null;
  private readonly button: HTMLButtonElement;
  private picture: Picture | null = null;
  private readonly update = () => this.place();

  constructor(private readonly root: HTMLElement) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'Button Button--primary RedlineChip';
    this.button.hidden = true;
    this.button.textContent = String(app.translator.trans('ernestdefoe-redline.forum.composer.edit_image'));
    // Keep the editor's focus and selection: on iOS, a tap that blurs the editor closes the
    // keyboard, the composer moves, and Safari's late click lands somewhere else. So a touch
    // starts the edit on pointerup (which stays with the button), and click serves mouse and keys.
    this.button.addEventListener('mousedown', (e) => e.preventDefault());
    this.button.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.button.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') this.edit();
    });
    this.button.addEventListener('click', () => this.edit());
    root.append(this.button);
    // The draft scrolls inside the composer: the button follows its picture.
    root.addEventListener('scroll', this.update, true);
  }

  bind(editor: TiptapEditor | null | undefined): void {
    if (!editor || editor === this.editor || editor.isDestroyed) return;
    this.unbind();
    this.editor = editor;
    editor.on('selectionUpdate', this.update);
    editor.on('blur', this.update);
    editor.on('update', this.update);
    this.place();
  }

  unbind(): void {
    this.editor?.off('selectionUpdate', this.update);
    this.editor?.off('blur', this.update);
    this.editor?.off('update', this.update);
    this.editor = null;
  }

  destroy(): void {
    this.unbind();
    this.root.removeEventListener('scroll', this.update, true);
    this.button.remove();
  }

  private place(): void {
    const editor = this.editor;
    this.picture = editor && !editor.isDestroyed ? pictureIn(editor) : null;
    const dom = this.picture && editor!.view.nodeDOM(this.picture.pos);

    if (!this.picture || !(dom instanceof HTMLElement)) {
      this.button.hidden = true;
      return;
    }

    const box = (dom.querySelector('img') ?? dom).getBoundingClientRect();
    const base = (editor!.view.dom.parentElement ?? this.root).getBoundingClientRect();
    const root = this.root.getBoundingClientRect();
    // Scrolled out of the draft: no button floating over the text instead.
    if (box.bottom < base.top + 24 || box.top > base.bottom - 24) {
      this.button.hidden = true;
      return;
    }
    this.button.hidden = false;
    this.button.style.left = `${Math.max(4, box.left - root.left + 8)}px`;
    this.button.style.top = `${Math.max(base.top - root.top + 4, box.top - root.top + 8)}px`;
  }

  private async edit(): Promise<void> {
    const editor = this.editor;
    const picture = this.picture;
    if (!editor || !picture || this.button.disabled) return;
    this.button.disabled = true;

    try {
      const flow = await load();
      const edited = await flow.editUpload(picture.url, picture.uuid);
      if (!edited || editor.isDestroyed) return;

      // The draft could have changed while the editor was open: only the same picture is swapped.
      const key = picture.node.type.name === 'image' ? 'src' : 'bbcode';
      const there = editor.state.doc.nodeAt(picture.pos);
      if (there?.type.name !== picture.node.type.name || there.attrs[key] !== picture.node.attrs[key]) return;

      const attrs = key === 'src' ? { src: edited.url } : { bbcode: rewrite(tokenAt(picture.node.attrs.bbcode, 0)!, edited) };

      editor.chain().focus().setNodeSelection(picture.pos).updateAttributes(picture.node.type.name, attrs).setNodeSelection(picture.pos).run();
    } catch (error) {
      failed(error);
    } finally {
      this.button.disabled = false;
      this.place();
    }
  }
}
