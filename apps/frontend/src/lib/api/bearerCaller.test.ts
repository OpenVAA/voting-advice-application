import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readBearerCaller } from './bearerCaller';

const { env, getUser, createSupabaseJobClient } = vi.hoisted(() => {
  const getUser = vi.fn();
  return {
    env: {} as Record<string, string | undefined>,
    getUser,
    createSupabaseJobClient: vi.fn(() => ({ auth: { getUser } }))
  };
});
vi.mock('#lib/server/privateEnv.ts', () => ({ env }));
vi.mock('#lib/supabase/job.ts', () => ({ createSupabaseJobClient }));

/** A token whose payload is `claims`; its signature is never read here. */
function token(claims: object): string {
  return `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
}

function callerOf(authorization?: string) {
  const headers = authorization === undefined ? undefined : { authorization };
  return readBearerCaller({ request: new Request('https://admin.example.com/', { headers }), fetch });
}

beforeEach(() => {
  vi.clearAllMocks();
  env.CONNECTED_PROGRAMS = 'true';
  env.CONNECTED_PROGRAMS_SECRET = 'the-secret';
  getUser.mockResolvedValue({ data: { user: { id: 'u-1' } }, error: null });
});

describe('readBearerCaller', () => {
  it('answers the verified user and the program the token was issued to', async () => {
    const value = token({ client_id: 'program-1' });
    expect(await callerOf(`Bearer ${value}`)).toMatchObject({ userId: 'u-1', clientId: 'program-1' });
    expect(getUser).toHaveBeenCalledWith(value);
    expect(createSupabaseJobClient).toHaveBeenCalledWith({
      accessToken: value,
      headers: { 'x-openvaa-program-secret': 'the-secret' }
    });
  });

  it('names no program for a token of the user’s own sign-in, and sends no secret with it', async () => {
    const value = token({});
    expect(await callerOf(`bearer ${value}`)).toMatchObject({ clientId: null });
    expect(createSupabaseJobClient).toHaveBeenCalledWith({ accessToken: value });
  });

  it('refuses a program while programs are switched off, and not the user’s own sign-in', async () => {
    env.CONNECTED_PROGRAMS = undefined;
    expect(await callerOf(`Bearer ${token({ client_id: 'program-1' })}`)).toBeUndefined();
    expect(await callerOf(`Bearer ${token({})}`)).toMatchObject({ userId: 'u-1', clientId: null });
  });

  it.each([undefined, '', 'Bearer', 'Basic abc', 'Bearer a b'])('asks nobody about the header %s', async (header) => {
    expect(await callerOf(header)).toBeUndefined();
    expect(getUser).not.toHaveBeenCalled();
  });

  it('refuses a token the auth service does not accept', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error('expired') });
    expect(await callerOf(`Bearer ${token({ client_id: 'program-1' })}`)).toBeUndefined();
  });

  it('throws when the auth service cannot be reached, rather than calling the token invalid', async () => {
    // The marks by which the auth client tells its own errors, and an outage among them.
    const outage = Object.assign(new Error('unavailable'), { __isAuthError: true, name: 'AuthRetryableFetchError' });
    getUser.mockResolvedValue({ data: { user: null }, error: outage });
    await expect(callerOf(`Bearer ${token({})}`)).rejects.toBe(outage);
  });
});
