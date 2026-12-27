import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COOKIE } from '#lib/cookies/index.ts';
import { POST } from './+server';

const ORIGIN = 'https://vaa.example.org';
const PROJECT = '00000000-0000-0000-0000-0000000000a1';
const countVoterSession = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock('#lib/server/voterSession.ts', () => ({ countVoterSession }));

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

beforeEach(() => countVoterSession.mockReset().mockResolvedValue(true));

describe('POST /api/voter-session', () => {
  it('counts a browser and remembers it for the session, with nothing about the visitor', async () => {
    const { answer, cookies } = visit();
    await expect((await answer).json()).resolves.toEqual({ admitted: true });
    expect(cookies.set).toHaveBeenCalledExactlyOnceWith(COOKIE.voterSession, PROJECT, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax'
    });
  });

  it('does not count a browser it remembers', async () => {
    const { answer } = visit({ cookie: PROJECT });
    await expect((await answer).json()).resolves.toEqual({ admitted: true });
    expect(countVoterSession).not.toHaveBeenCalled();
  });

  it('counts a browser that remembers another project', async () => {
    await visit({ cookie: 'other' }).answer;
    expect(countVoterSession).toHaveBeenCalledOnce();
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
