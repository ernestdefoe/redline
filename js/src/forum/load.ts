import app from 'flarum/forum/app';
import RequestError from 'flarum/common/utils/RequestError';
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

/** Anything that went wrong outside a request (whose errors Flarum already shows): said, not swallowed. */
export function failed(error: unknown): void {
  console.error('[redline]', error);
  if (!(error instanceof RequestError)) app.alerts.show({ type: 'error' }, app.translator.trans('core.lib.error.generic_message'));
}
