/**
 * The preview entry: a caller with a session goes on to the Voter App; a caller with none is sent to sign in and back, on the Contestant App's sign-in page where administrators sign in on a project's own host and on the Admin App's otherwise.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

const { adminsSignInOnProjectHost } = vi.hoisted(() => ({ adminsSignInOnProjectHost: vi.fn() }));

vi.mock('#lib/server/project/resolution.ts', () => ({ adminsSignInOnProjectHost }));

const { GET } = await import('./+server');

/** The address the endpoint redirects to for a caller with or without a session. */
async function locationFor(session: object | null): Promise<{ status: number; location: string }> {
  const event = {
    locals: { currentLocale: 'fi', safeGetSession: async () => ({ session }) }
  } as unknown as Parameters<typeof GET>[0];
  try {
    await GET(event);
  } catch (thrown) {
    return thrown as { status: number; location: string };
  }
  throw new Error('The endpoint did not redirect');
}

afterEach(() => vi.resetAllMocks());

describe('GET /preview', () => {
  it('sends a caller with a session to the Voter App', async () => {
    adminsSignInOnProjectHost.mockReturnValue(true);
    expect(await locationFor({})).toEqual({ status: 303, location: '/fi/' });
  });

  it.each([
    [true, '/fi/contestant/login/email?redirectTo=preview'],
    [false, '/fi/admin/login?redirectTo=preview']
  ])(
    'sends a caller with no session to sign in and back (on the project host: %s)',
    async (onProjectHost, location) => {
      adminsSignInOnProjectHost.mockReturnValue(onProjectHost);
      expect(await locationFor(null)).toEqual({ status: 303, location });
    }
  );
});
