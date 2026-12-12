import app from 'flarum/forum/app';
import extractText from 'flarum/common/utils/extractText';
import open, { EDITABLE } from './open';

export interface Edited {
  url: string;
  uuid: string;
  thumbnailUrl: string | null;
}

interface UploadedFile {
  attributes: { uuid: string; url: string; thumbnailUrl?: string | null };
}

const t = (key: string, params: Record<string, any> = {}) => app.translator.trans(key, params);

function fail(key: string, params: Record<string, any> = {}): null {
  app.alerts.show({ type: 'error' }, t(key, params));
  return null;
}

function nameFrom(url: string): string {
  const last = decodeURIComponent(new URL(url, window.location.href).pathname.split('/').pop() || 'image.png');
  // fof/upload stores files as <timestamp>-<micro>-<name>: show the member the name they gave it.
  return last.replace(/^\d{9,}-\d+-/, '');
}

function tooBig(file: File): boolean {
  const max = (app.forum.attribute<number>('redlineMaxSize') || 0) * 1024;
  return max > 0 && file.size > max;
}

async function upload(file: File): Promise<Edited> {
  const body = new FormData();
  body.append('files[]', file);
  const result = await app.request<{ data: UploadedFile[] }>({
    method: 'POST',
    url: app.forum.attribute('apiUrl') + '/fof/upload',
    serialize: (raw: FormData) => raw,
    body,
  });
  const { uuid, url, thumbnailUrl } = result.data[0].attributes;
  return { uuid, url, thumbnailUrl: thumbnailUrl ?? null };
}

/**
 * Edits one of the member's uploads already in the draft. Resolves with the new upload, or null
 * if they cancelled or something stopped it (the member has been told why). The old upload stays
 * until the post is saved: the server removes it then, if nothing shows it any more.
 */
export async function editUpload(url: string, uuid: string | null): Promise<Edited | null> {
  let blob: Blob;
  try {
    const response = await fetch(url, { credentials: 'same-origin', mode: 'cors' });
    if (!response.ok) throw new Error(String(response.status));
    blob = await response.blob();
  } catch (e) {
    return fail('ernestdefoe-redline.forum.errors.unreachable');
  }

  if (!EDITABLE.includes(blob.type)) return fail('ernestdefoe-redline.forum.errors.type');

  const file = await open(blob, nameFrom(url), extractText(t('ernestdefoe-redline.forum.editor.update')));
  if (!file) return null;
  if (tooBig(file)) return fail('ernestdefoe-redline.forum.errors.too_big', { size: app.forum.attribute<number>('redlineMaxSize') });

  const edited = await upload(file);
  await app.request({
    method: 'POST',
    url: app.forum.attribute('apiUrl') + '/redline-replacements',
    body: { data: { type: 'redline-replacements', attributes: { from: uuid ?? url, to: edited.uuid } } },
  });

  return edited;
}

/**
 * Pictures about to be uploaded, each opened in the editor first. Cancel leaves a picture out:
 * whoever wanted to cover something in it should not find it posted as it was.
 */
export async function editBeforeUpload(files: File[]): Promise<File[]> {
  const out: File[] = [];
  for (const file of files) {
    if (!EDITABLE.includes(file.type)) {
      out.push(file);
      continue;
    }
    const edited = await open(file, file.name, extractText(t('ernestdefoe-redline.forum.editor.insert')));
    if (edited && tooBig(edited)) fail('ernestdefoe-redline.forum.errors.too_big', { size: app.forum.attribute<number>('redlineMaxSize') });
    else if (edited) out.push(edited);
  }
  return out;
}
