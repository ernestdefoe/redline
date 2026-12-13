import app from 'flarum/forum/app';
import { extend, override } from 'flarum/common/extend';
import FieldSet from 'flarum/common/components/FieldSet';
import Switch from 'flarum/common/components/Switch';
import TextEditor from 'flarum/common/components/TextEditor';
import type SettingsPage from 'flarum/forum/components/SettingsPage';
import type ItemList from 'flarum/common/utils/ItemList';
import type Mithril from 'mithril';
import MarkdownButton from './adapters/markdown';
import { PictureChip } from './adapters/prosemirror';
import load, { failed } from './load';

export { default as extend } from './extend';

/** What fof/rich-text and Redline keep on core's TextEditor. */
interface TextEditorExtras {
  attrs: { composer: { editor?: { editor?: unknown } } };
  tiptapEditor?: unknown;
  redlineChip?: PictureChip;
}

const extras = (editor: TextEditor) => editor as unknown as TextEditorExtras;

/*
 * Everything here is small and loads with the forum. The editor itself is a separate chunk
 * (./editor), fetched the first time someone opens it.
 */
app.initializers.add('ernestdefoe-redline', () => {
  const canEdit = () => !!app.forum.attribute('redlineCanEdit');

  // Markdown, or no formatting editor at all: core's textarea driver.
  extend(TextEditor.prototype, 'toolbarItems', function (items: ItemList<Mithril.Children>) {
    if (canEdit()) items.add('redline', <MarkdownButton composer={extras(this).attrs.composer} />, -20);
  });

  // Scribe and Rich Text: both are TipTap, so one button over the selected picture serves both.
  extend(TextEditor.prototype, 'oncreate', function () {
    if (canEdit()) extras(this).redlineChip = new PictureChip(this.element as HTMLElement);
  });
  extend(TextEditor.prototype, 'onupdate', function () {
    const editor = extras(this);
    editor.redlineChip?.bind((editor.tiptapEditor ?? editor.attrs.composer.editor?.editor) as Parameters<PictureChip['bind']>[0]);
  });
  extend(TextEditor.prototype, 'onremove', function () {
    extras(this).redlineChip?.destroy();
  });

  // Edit before upload, for members who turned it on: fof/upload's button, drop and paste all come here.
  override(
    'ext:fof/upload/forum/handler/Uploader',
    'upload',
    function (this: unknown, original: (files: File[], addBBcode: boolean) => Promise<void>, files: unknown, bbcode: unknown) {
      const list = Array.from(files as ArrayLike<File>);
      const addBBcode = bbcode !== false;
      if (!canEdit() || !app.session.user?.preferences()?.redlineBeforeInsert || !list.some((f) => f.type.startsWith('image/'))) {
        return original(list, addBBcode);
      }
      return load()
        .then((flow) => flow.editBeforeUpload(list))
        .then((edited) => (edited.length ? original(edited, addBBcode) : undefined))
        .catch(failed);
    }
  );

  extend<SettingsPage, 'settingsItems'>('flarum/forum/components/SettingsPage', 'settingsItems', function (items) {
    const user = this.user;
    if (!canEdit() || !user) return;
    const page = this as SettingsPage & { redlineSaving?: boolean };

    items.add(
      'redline',
      <FieldSet className="Settings-redline FieldSet--min" label={app.translator.trans('ernestdefoe-redline.forum.settings.heading')}>
        <Switch
          state={!!user.preferences()?.redlineBeforeInsert}
          loading={page.redlineSaving}
          onchange={(value: boolean) => {
            page.redlineSaving = true;
            user.savePreferences({ redlineBeforeInsert: value }).then(() => {
              page.redlineSaving = false;
              m.redraw();
            });
          }}
        >
          {app.translator.trans('ernestdefoe-redline.forum.settings.before_insert')}
        </Switch>
      </FieldSet>,
      65
    );
  });
});
