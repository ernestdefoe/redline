import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOwnUpload, rewrite, tokenAt } from '../src/forum/tokens.ts';

const preview = '[upl-image-preview uuid=a1b2 url=https://forum.test/assets/files/2026-12-13/123456789-1-shot.png alt=shot.png thumbnail_url=https://forum.test/assets/files/2026-12-13/123456789-1-shot-thumb.png]';
const draft = `Turn this on first:\n\n${preview}\n\nThen save.`;

test('finds the fof/upload tag the caret is in, and nothing outside it', () => {
  const at = draft.indexOf('uuid');
  const token = tokenAt(draft, at);
  assert.equal(token?.kind, 'preview');
  assert.equal(token?.uuid, 'a1b2');
  assert.equal(token?.url, 'https://forum.test/assets/files/2026-12-13/123456789-1-shot.png');
  assert.equal(draft.slice(token!.start, token!.end), preview);

  assert.equal(tokenAt(draft, 3), null);
  assert.equal(tokenAt(draft, draft.length - 2), null);
  // A selection running out of the tag is not "inside" it.
  assert.equal(tokenAt(draft, at, draft.length), null);
});

test('reads Markdown, [img] and [upl-image] pictures', () => {
  const md = 'See ![the switch](https://forum.test/assets/files/a.png "Settings") here';
  assert.deepEqual(
    { kind: tokenAt(md, 8)?.kind, url: tokenAt(md, 8)?.url, uuid: tokenAt(md, 8)?.uuid },
    { kind: 'markdown', url: 'https://forum.test/assets/files/a.png', uuid: null }
  );

  const img = 'x [img]https://forum.test/assets/files/b.jpg[/img] y';
  assert.equal(tokenAt(img, 10)?.url, 'https://forum.test/assets/files/b.jpg');

  const full = '[upl-image uuid=c3 size=full url=https://forum.test/assets/files/c.webp]c.webp[/upl-image]';
  assert.equal(tokenAt(full, full.length - 3)?.uuid, 'c3');
});

test('rewrites a picture to the edited upload, keeping alt text, size and title', () => {
  const next = { uuid: 'z9', url: 'https://forum.test/assets/files/new.png', thumbnailUrl: 'https://forum.test/assets/files/new-thumb.png' };

  assert.equal(
    rewrite(tokenAt(preview, 5)!, next),
    '[upl-image-preview uuid=z9 url=https://forum.test/assets/files/new.png alt=shot.png thumbnail_url=https://forum.test/assets/files/new-thumb.png]'
  );

  const md = '![the switch](https://forum.test/assets/files/a.png "Settings")';
  assert.equal(rewrite(tokenAt(md, 3)!, next), '![the switch](https://forum.test/assets/files/new.png "Settings")');

  const full = '[upl-image uuid=c3 size=full url=https://forum.test/assets/files/c.webp]c.webp[/upl-image]';
  assert.equal(rewrite(tokenAt(full, 2)!, next), '[upl-image uuid=z9 size=full url=https://forum.test/assets/files/new.png]c.webp[/upl-image]');
});

test('only the forum\'s own uploads are offered for editing', () => {
  const base = 'https://forum.test/assets/files/';
  assert.equal(isOwnUpload({ uuid: 'a1', url: 'https://cdn.example/x.png' }, base), true);
  assert.equal(isOwnUpload({ uuid: null, url: 'https://forum.test/assets/files/a.png' }, base), true);
  assert.equal(isOwnUpload({ uuid: null, url: 'https://elsewhere.example/a.png' }, base), false);
  assert.equal(isOwnUpload({ uuid: null, url: 'https://forum.test/assets/avatars/a.png' }, base), false);
});
