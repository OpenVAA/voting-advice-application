/**
 * The Help page's load: the signed-in user's own address for the support form's reply field, and nothing for a visitor who is not signed in.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { PLACEHOLDER_EMAIL_DOMAIN } from '#lib/contestant/utils/identityProviderAccount.ts';

const { load } = await import('./+page.server');

/** The load's event, with a `safeGetSession` answering the user given. */
function eventWith(user: { id: string; email?: string } | null) {
  return {
    locals: {
      safeGetSession: async () => ({ session: user ? { expires_at: 0 } : null, user })
    }
  } as unknown as Parameters<typeof load>[0];
}

describe('the Help page load', () => {
  it('answers the signed-in user’s address and nothing else', async () => {
    expect(await load(eventWith({ id: 'user-1', email: 'candidate@example.org' }))).toEqual({
      replyEmail: 'candidate@example.org'
    });
  });

  it('answers no address for a visitor who is not signed in', async () => {
    expect(await load(eventWith(null))).toEqual({ replyEmail: null });
  });

  it('answers no address for a user without one', async () => {
    expect(await load(eventWith({ id: 'user-2', email: '' }))).toEqual({ replyEmail: null });
  });

  it('answers no address for a user on a placeholder address', async () => {
    const email = `persistent-id@${PLACEHOLDER_EMAIL_DOMAIN}`;
    expect(await load(eventWith({ id: 'user-3', email }))).toEqual({ replyEmail: null });
  });
});
