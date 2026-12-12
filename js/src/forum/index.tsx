import app from 'flarum/forum/app';
import { extend, override } from 'flarum/common/extend';
import FieldSet from 'flarum/common/components/FieldSet';
import Switch from 'flarum/common/components/Switch';
import type ItemList from 'flarum/common/utils/ItemList';
import type Mithril from 'mithril';
import MarkdownButton from './adapters/markdown';
import { PictureChip } from './adapters/prosemirror';
import load, { failed } from './load';

export { default as extend } from './extend';

/*
 * Everything here is small and loads with the forum. The editor itself is a separate chunk
 * (./editor), fetched the first time someone opens it.
 */
app.initializers.add('ernestdefoe-redline', () => {
  const canEdit = () => !!app.forum.attribute('redlineCanEdit');

  // Markdown, or no formatting editor at all: core's textarea driver.
  extend('flarum/common/components/TextEditor', 'toolbarItems', function (this: any, items: ItemList<Mithril.Children>) {
    if (canEdit()) items.add('redline', <MarkdownButton composer={this.attrs.composer} />, -20);
  });

  // Scribe and Rich Text: both are TipTap, so one button over the selected picture serves both.
  extend('flarum/common/components/TextEditor', 'oncreate', function (this: any) {
    if (canEdit()) this.redlineChip = new PictureChip(this.element);
  });
  extend('flarum/common/components/TextEditor', 'onupdate', function (this: any) {
    this.redlineChip?.bind(this.tiptapEditor ?? this.attrs.composer?.editor?.editor);
  });
  extend('flarum/common/components/TextEditor', 'onremove', function (this: any) {
    this.redlineChip?.destroy();
  });

  // Edit before upload, for members who turned it on: fof/upload's button, drop and paste all come here.
  override(
    'ext:fof/upload/forum/handler/Uploader',
    'upload',
    function (this: any, original: (files: File[], addBBcode: boolean) => Promise<void>, files: unknown, bbcode: unknown) {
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

  extend('flarum/forum/components/SettingsPage', 'settingsItems', function (this: any, items: ItemList<Mithril.Children>) {
    if (!canEdit()) return;
    const user = this.user;

    items.add(
      'redline',
      <FieldSet className="Settings-redline FieldSet--min" label={app.translator.trans('ernestdefoe-redline.forum.settings.heading')}>
        <Switch
          state={!!user.preferences()?.redlineBeforeInsert}
          loading={this.redlineSaving}
          onchange={(value: boolean) => {
            this.redlineSaving = true;
            user.savePreferences({ redlineBeforeInsert: value }).then(() => {
              this.redlineSaving = false;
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
