/**
 * Pictures written as text: what the Markdown editor holds, and what fof/upload inserts.
 *
 *   [upl-image-preview uuid=… url=… alt=… thumbnail_url=…]
 *   [upl-image uuid=… size=… url=…]name[/upl-image]
 *   ![alt](url "title")
 *   [img]url[/img]
 *
 * Kept free of the forum so the tests can run it in Node.
 */

export type TokenKind = 'preview' | 'image' | 'markdown' | 'img';

export interface ImageToken {
  kind: TokenKind;
  start: number;
  end: number;
  text: string;
  url: string;
  uuid: string | null;
}

export interface Replacement {
  url: string;
  uuid: string;
  thumbnailUrl?: string | null;
}

const PATTERNS: Array<[TokenKind, RegExp]> = [
  ['preview', /\[upl-image-preview\s+([^\]]*)\]/g],
  ['image', /\[upl-image\s+([^\]]*)\][\s\S]*?\[\/upl-image\]/g],
  ['markdown', /!\[[^\]\n]*\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"\n]*")?\s*\)/g],
  ['img', /\[img\]\s*([^\s[\]]+)\s*\[\/img\]/gi],
];

/** How far either side of the caret a picture's text can reach. */
const WINDOW = 4000;

function attribute(attrs: string, name: string): string | null {
  const match = new RegExp(`(?:^|\\s)${name}=("[^"]*"|'[^']*'|\\S+)`, 'i').exec(attrs);
  if (!match) return null;
  const value = match[1];
  return /^["']/.test(value) ? value.slice(1, -1) : value;
}

function tokenFrom(kind: TokenKind, match: RegExpExecArray, offset: number): ImageToken | null {
  const text = match[0];
  const start = offset + match.index;
  const found =
    kind === 'preview' || kind === 'image' ? { url: attribute(match[1], 'url'), uuid: attribute(match[1], 'uuid') } : { url: match[1], uuid: null };

  return found.url ? { kind, start, end: start + text.length, text, url: found.url, uuid: found.uuid } : null;
}

/** The picture whose text holds the caret (or the whole selection), if there is one. */
export function tokenAt(value: string, from: number, to: number = from): ImageToken | null {
  const offset = Math.max(0, from - WINDOW);
  const slice = value.slice(offset, Math.min(value.length, to + WINDOW));

  for (const [kind, pattern] of PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(slice))) {
      const start = offset + match.index;
      const end = start + match[0].length;
      if (start > from) break;
      if (from >= start && to <= end) return tokenFrom(kind, match, offset);
    }
  }

  return null;
}

function setAttribute(attrs: string, name: string, value: string): string {
  const pattern = new RegExp(`((?:^|\\s)${name}=)("[^"]*"|'[^']*'|\\S+)`, 'i');
  return pattern.test(attrs) ? attrs.replace(pattern, (_all, key: string) => key + value) : attrs;
}

/** The same picture's text, pointing at the edited upload. Alt text, size and title stay. */
export function rewrite(token: ImageToken, next: Replacement): string {
  if (token.kind === 'preview' || token.kind === 'image') {
    const tag = token.kind === 'preview' ? 'upl-image-preview' : 'upl-image';
    const open = new RegExp(`^\\[${tag}\\s+([^\\]]*)\\]`);

    return token.text.replace(open, (_all, attrs: string) => {
      let out = setAttribute(attrs, 'uuid', next.uuid);
      out = setAttribute(out, 'url', next.url);
      if (next.thumbnailUrl) out = setAttribute(out, 'thumbnail_url', next.thumbnailUrl);
      return `[${tag} ${out}]`;
    });
  }

  return token.text.replace(token.url, next.url);
}

/**
 * Whether a picture is one of the forum's own uploads, so Redline may open it: a fof/upload tag
 * always is; a plain address only when it is under the forum's own files.
 */
export function isOwnUpload(token: Pick<ImageToken, 'uuid' | 'url'>, filesBase: string): boolean {
  if (token.uuid) return true;
  return filesBase !== '' && token.url.startsWith(filesBase);
}
