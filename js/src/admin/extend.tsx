import app from 'flarum/admin/app';
import Extend from 'flarum/common/extenders';
import OriginalsList from './OriginalsList';

/* The one setting, and the list of what it keeps. The default lives in extend.php. */
export default [
  new Extend.Admin()
    .setting(
      () => ({
        setting: 'ernestdefoe-redline.keep_originals',
        type: 'boolean',
        label: app.translator.trans('ernestdefoe-redline.admin.settings.keep_originals'),
        help: app.translator.trans('ernestdefoe-redline.admin.settings.keep_originals_help'),
      }),
      100
    )
    .customSetting(() => <OriginalsList />, 90),
];
