import type * as Flow from './editor/flow';

let chunk: Promise<typeof Flow> | null = null;

/** The editor and everything it needs: one chunk, fetched the first time someone opens it. */
export default function load(): Promise<typeof Flow> {
  chunk ??= import('./editor/flow').catch((error) => {
    chunk = null;
    throw error;
  });
  return chunk;
}
