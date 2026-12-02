/**
 * The server's error hook.
 *
 * `handleError` answers the error the error page renders: its `message` is the response's status, which the page replaces with that status's translated message, `error.default` when there is none. A server error is logged through the shared logger and never reaches the page; a missing page is not logged; an error the app throws with `error(...)` is left as it was thrown.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleError } from './hooks.server';
import type { RequestEvent } from '@sveltejs/kit';
import type { MockInstance } from 'vitest';

const event = {} as RequestEvent;

describe('handleError', () => {
  let logError: MockInstance<typeof log.error>;
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logError.mockRestore();
    consoleError.mockRestore();
  });

  it('answers a page that does not exist with the message 404', async () => {
    const error = { status: 404, message: 'Not Found: /no-such-page' };
    expect(await handleError({ kind: 'framework', error, event })).toEqual({ message: '404' });
  });

  it('answers a server error with the message 500', async () => {
    const error = new Error('the database is unreachable');
    expect(await handleError({ kind: 'unknown', error, event })).toEqual({ message: '500' });
  });

  it('logs a server error through the shared logger, with the error, and returns nothing of it', async () => {
    const error = new Error('the database is unreachable');
    const answer = await handleError({ kind: 'unknown', error, event });
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith('Server error', { err: error, status: 500 });
    expect(consoleError).not.toHaveBeenCalled();
    expect(JSON.stringify(answer)).not.toContain('unreachable');
  });

  it('logs nothing for a page that does not exist', async () => {
    const error = { status: 404, message: 'Not Found: /no-such-page' };
    await handleError({ kind: 'framework', error, event });
    expect(logError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('keeps the status and message of an error the app throws with error(...), and logs nothing', async () => {
    const error = { status: 403, message: 'not yours' };
    expect(await handleError({ kind: 'app', error, event })).toBeUndefined();
    expect(logError).not.toHaveBeenCalled();
  });
});
