import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COOKIE } from '#lib/cookies/index.ts';
import { signVisit } from '#lib/server/voterSessionKeys.ts';
import { POST } from './+server';

const ORIGIN = 'https://vaa.example.org';
const PROJECT = '00000000-0000-0000-0000-0000000000a1';
const countVoterSession = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock('#lib/server/voterSession.ts', () => ({ countVoterSession }));
const constants = vi.hoisted(() => ({ IDENTITY_CALLBACK_SERVER_SECRET: 'secret' as string | undefined }));
vi.mock('#lib/server/constants.ts', () => ({ constants }));
const SIGNED = signVisit('secret', PROJECT);

function visit({
  cookie,
  projectId = PROJECT as string | undefined,
  origin = ORIGIN
}: { cookie?: string; projectId?: string; origin?: string } = {}) {
  const cookies = { get: vi.fn(() => cookie), set: vi.fn() };
  const request = new Request(`${ORIGIN}/api/voter-session`, { method: 'POST', headers: { origin } });
  const answer = POST({ cookies, fetch, locals: { projectId }, request, url: new URL(request.url) } as never);
  return { answer, cookies };
}

beforeEach(() => {
  constants.IDENTITY_CALLBACK_SERVER_SECRET = 'secret';
  countVoterSession.mockReset().mockResolvedValue(true);
});

describe('POST /api/voter-session', () => {
  it('counts a browser and remembers it for the session, with nothing about the visitor', async () => {
    const { answer, cookies } = visit();
    await expect((await answer).json()).resolves.toEqual({ admitted: true });
    expect(cookies.set).toHaveBeenCalledExactlyOnceWith(COOKIE.voterSession, SIGNED, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax'
    });
  });

  it('does not count a browser it remembers', async () => {
    const { answer } = visit({ cookie: SIGNED });
    await expect((await answer).json()).resolves.toEqual({ admitted: true });
    expect(countVoterSession).not.toHaveBeenCalled();
  });

  it.each([
    ['another project', signVisit('secret', '00000000-0000-0000-0000-0000000000b2')],
    ['the project with no signature', PROJECT],
    ['the project signed with another key', signVisit('another', PROJECT)]
  ])('counts a browser whose cookie holds %s', async (_what, cookie) => {
    await visit({ cookie }).answer;
    expect(countVoterSession).toHaveBeenCalledOnce();
  });

  it('remembers nothing while the secret is unset', async () => {
    constants.IDENTITY_CALLBACK_SERVER_SECRET = undefined;
    const { answer, cookies } = visit({ cookie: PROJECT });
    await expect((await answer).json()).resolves.toEqual({ admitted: true });
    expect(countVoterSession).toHaveBeenCalledOnce();
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('does not remember a visit that was refused', async () => {
    countVoterSession.mockResolvedValue(false);
    const { answer, cookies } = visit();
    await expect((await answer).json()).resolves.toEqual({ admitted: false });
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('counts nothing for another site', async () => {
    expect((await visit({ origin: 'https://elsewhere.example' }).answer).status).toBe(403);
    expect(countVoterSession).not.toHaveBeenCalled();
  });

  it('answers 404 to a request that names no project', async () => {
    const request = new Request(`${ORIGIN}/api/voter-session`, { method: 'POST', headers: { origin: ORIGIN } });
    const answer = await POST({ cookies: {}, fetch, locals: {}, request, url: new URL(request.url) } as never);
    expect(answer.status).toBe(404);
  });
});
