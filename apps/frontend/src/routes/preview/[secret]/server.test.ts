/**
 * A preview link: one that works is opened once, its secret kept in a cookie until it runs out; every address of the shape leads to the Voter App.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { createDataWriter, openPreviewLink } = vi.hoisted(() => ({
  createDataWriter: vi.fn(),
  openPreviewLink: vi.fn()
}));

vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter }));
vi.mock('#lib/routes/index.ts', () => ({
  buildRoute: ({ route, locale }: { route: string; locale: string }) => `/${locale}/${route}`
}));

const { GET } = await import('./+server');

const SECRET = 'a'.repeat(64);
const EXPIRES = new Date('2027-02-01T10:00:00Z');

/** Ask for a link's address, and answer the redirect and the cookies it set. */
async function open(secret: string, { projectId = 'proj-1', protocol = 'https:' } = {}) {
  createDataWriter.mockReturnValue({ openPreviewLink });
  const set = vi.fn();
  const event = {
    cookies: { set },
    fetch,
    locals: { currentLocale: 'fi', projectId: projectId || undefined },
    params: { secret },
    url: { protocol }
  } as unknown as Parameters<typeof GET>[0];
  try {
    await GET(event);
  } catch (thrown) {
    return { redirect: thrown as { status: number; location: string }, set };
  }
  throw new Error('The endpoint did not redirect');
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('GET /preview/[secret]', () => {
  it.each([
    ['https:', true],
    ['http:', false]
  ])('keeps the secret of a link that works until the link runs out (%s)', async (protocol, secure) => {
    openPreviewLink.mockResolvedValue(EXPIRES);
    const { redirect, set } = await open(SECRET, { protocol });
    expect(openPreviewLink).toHaveBeenCalledExactlyOnceWith(SECRET);
    expect(set).toHaveBeenCalledExactlyOnceWith('openvaa-preview', SECRET, {
      path: '/',
      expires: EXPIRES,
      httpOnly: false,
      sameSite: 'lax',
      secure
    });
    expect(redirect).toEqual({ status: 303, location: '/fi/Home' });
  });

  it('sets no cookie for a link that does not work', async () => {
    openPreviewLink.mockResolvedValue(null);
    const { redirect, set } = await open(SECRET);
    expect(set).not.toHaveBeenCalled();
    expect(redirect).toEqual({ status: 303, location: '/fi/Home' });
  });

  it.each([
    ['a secret of another shape', 'short', 'proj-1'],
    ['a request that names no project', SECRET, '']
  ])('asks nothing for %s', async (_label, secret, projectId) => {
    const { redirect, set } = await open(secret, { projectId });
    expect(createDataWriter).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(redirect.location).toBe('/fi/Home');
  });

  it('leads to the Voter App and logs one line when the link cannot be read', async () => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    openPreviewLink.mockRejectedValue(new Error('no'));
    const { redirect, set } = await open(SECRET);
    expect(set).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledTimes(1);
    expect(redirect.location).toBe('/fi/Home');
  });
});
