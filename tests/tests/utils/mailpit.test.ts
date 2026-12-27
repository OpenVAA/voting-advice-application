/**
 * Unit tests for the deletion of the mail catcher's messages.
 *
 * Run: yarn test:unit:tests mailpit
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteMessages, MAILPIT_URL, MailpitStatusError } from './mailpit';

afterEach(() => vi.unstubAllGlobals());

/** Replaces `fetch` with one that answers the status. */
function stubFetch(status: number) {
  const fetch = vi.fn(async () => new Response('ok', { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('deleteMessages', () => {
  it('asks for the deletion of the named messages', async () => {
    const fetch = stubFetch(200);
    await deleteMessages(['a', 'b']);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${MAILPIT_URL}/api/v1/messages`,
      expect.objectContaining({ method: 'DELETE', body: '{"IDs":["a","b"]}' })
    );
  });

  it('asks nothing for no message, which the catcher would read as every message', async () => {
    const fetch = stubFetch(200);
    await deleteMessages([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws when the catcher answers an error', async () => {
    stubFetch(500);
    await expect(deleteMessages(['a'])).rejects.toThrow(MailpitStatusError);
  });
});
