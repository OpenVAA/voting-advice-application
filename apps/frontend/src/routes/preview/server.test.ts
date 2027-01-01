/**
 * The preview entry: a caller with a session goes on to the Voter App; a caller with none is sent to sign in and back, on the Contestant App's sign-in page in `host` mode and on the Admin App's otherwise.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

const { projectResolution } = vi.hoisted(() => ({ projectResolution: vi.fn() }));

vi.mock('#lib/server/project/resolution.ts', () => ({ projectResolution }));
vi.mock('#lib/routes/index.ts', () => ({
  PREVIEW_REDIRECT_TARGET: 'preview',
  buildRoute: ({ route, locale }: { route: string; locale: string }) => `/${locale}/${route}`
}));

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
    projectResolution.mockReturnValue({ mode: 'host' });
    expect(await locationFor({})).toEqual({ status: 303, location: '/fi/Home' });
  });

  it.each([
    ['host', '/fi/ContestantAppLoginEmail?redirectTo=preview'],
    ['single', '/fi/AdminAppLogin?redirectTo=preview']
  ])('in %s mode sends a caller with no session to sign in and back', async (mode, location) => {
    projectResolution.mockReturnValue({ mode });
    expect(await locationFor(null)).toEqual({ status: 303, location });
  });
});
