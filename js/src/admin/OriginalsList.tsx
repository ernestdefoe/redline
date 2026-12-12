import app from 'flarum/admin/app';
import Component from 'flarum/common/Component';
import Button from 'flarum/common/components/Button';
import LoadingIndicator from 'flarum/common/components/LoadingIndicator';
import humanTime from 'flarum/common/helpers/humanTime';
import extractText from 'flarum/common/utils/extractText';

interface Row {
  id: string;
  attributes: { baseName: string; size: number; postId: number | null; createdAt: string };
  relationships?: { user?: { data?: { id: string } | null } };
}

interface Page {
  data: Row[];
  included?: Array<{ type: string; id: string; attributes: { displayName?: string; username?: string } }>;
  links?: { next?: string };
}

const t = (key: string, params: Record<string, any> = {}) => app.translator.trans(key, params);

/** Kept originals: who, when, which post, with a download and a delete for each. */
export default class OriginalsList extends Component {
  rows: Row[] = [];
  names = new Map<string, string>();
  next: string | null = null;
  loading = true;

  oninit(vnode: any) {
    super.oninit(vnode);
    this.load(app.forum.attribute('apiUrl') + '/redline-originals');
  }

  load(url: string): void {
    this.loading = true;
    app.request<Page>({ method: 'GET', url }).then((page) => {
      this.rows.push(...page.data);
      page.included?.forEach(
        (user) => user.type === 'users' && this.names.set(user.id, user.attributes.displayName ?? user.attributes.username ?? '')
      );
      this.next = page.links?.next ?? null;
      this.loading = false;
      m.redraw();
    });
  }

  remove(row: Row): void {
    if (!confirm(extractText(t('ernestdefoe-redline.admin.originals.delete_confirmation', { name: row.attributes.baseName })))) return;
    app.request({ method: 'DELETE', url: `${app.forum.attribute('apiUrl')}/redline-originals/${row.id}` }).then(() => {
      this.rows = this.rows.filter((r) => r !== row);
      m.redraw();
    });
  }

  view() {
    const api = app.forum.attribute('apiUrl');
    const base = app.forum.attribute('baseUrl');

    return (
      <div className="Form-group RedlineOriginals">
        <label>{t('ernestdefoe-redline.admin.originals.heading')}</label>
        <p className="helpText">{t('ernestdefoe-redline.admin.originals.help')}</p>
        {this.rows.length ? (
          <table className="RedlineOriginals-table">
            <thead>
              <tr>
                <th>{t('ernestdefoe-redline.admin.originals.picture')}</th>
                <th>{t('ernestdefoe-redline.admin.originals.member')}</th>
                <th>{t('ernestdefoe-redline.admin.originals.post')}</th>
                <th>{t('ernestdefoe-redline.admin.originals.kept')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {this.rows.map((row) => {
                const user = row.relationships?.user?.data?.id;
                return (
                  <tr>
                    <td>
                      <a href={`${api}/redline-originals/${row.id}/download`}>{row.attributes.baseName}</a>
                    </td>
                    <td>{user ? this.names.get(user) : null}</td>
                    <td>
                      {row.attributes.postId ? (
                        <a href={`${base}/p/${row.attributes.postId}`}>#{row.attributes.postId}</a>
                      ) : (
                        t('ernestdefoe-redline.admin.originals.post_deleted')
                      )}
                    </td>
                    <td>{humanTime(new Date(row.attributes.createdAt))}</td>
                    <td>
                      <Button
                        className="Button Button--link"
                        icon="fas fa-trash"
                        aria-label={t('ernestdefoe-redline.admin.originals.delete')}
                        onclick={() => this.remove(row)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : this.loading ? null : (
          <p className="RedlineOriginals-empty">{t('ernestdefoe-redline.admin.originals.empty')}</p>
        )}
        {this.loading ? <LoadingIndicator size="small" display="inline" /> : null}
        {this.next && !this.loading ? (
          <Button className="Button" onclick={() => this.load(this.next!)}>
            {t('ernestdefoe-redline.admin.originals.load_more')}
          </Button>
        ) : null}
      </div>
    );
  }
}
