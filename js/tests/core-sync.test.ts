import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/*
 * The drawing core is shared, byte for byte, with Redline for WoltLab Suite. Its tools/sync-core.sh copies
 * these files there and writes core.sha256 into both repos; each repo checks its own copy against it. A change
 * here fails this test until it is synced, so the two never drift apart unnoticed.
 */
test('the drawing core matches the list shared with the WoltLab package', () => {
  const listed = readFileSync(new URL('../core.sha256', import.meta.url), 'utf8').trim().split('\n');
  for (const line of listed) {
    const [sum, name] = line.split(/\s+/);
    const actual = createHash('sha256').update(readFileSync(new URL(`../src/forum/editor/${name}`, import.meta.url))).digest('hex');
    assert.equal(actual, sum, `${name} changed since the last sync with the WoltLab package`);
  }
});
