import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readBearerCaller } from './bearerCaller';

const { getUser, createSupabaseJobClient } = vi.hoisted(() => {
  const getUser = vi.fn();
  return { getUser, createSupabaseJobClient: vi.fn(() => ({ auth: { getUser } })) };
});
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
  getUser.mockResolvedValue({ data: { user: { id: 'u-1' } }, error: null });
});

describe('readBearerCaller', () => {
  it('answers the verified user and the program the token was issued to', async () => {
    const value = token({ client_id: 'program-1' });
    expect(await callerOf(`Bearer ${value}`)).toMatchObject({ userId: 'u-1', clientId: 'program-1' });
    expect(getUser).toHaveBeenCalledWith(value);
    expect(createSupabaseJobClient).toHaveBeenCalledWith({ accessToken: value });
  });

  it('names no program for a token of the user’s own sign-in', async () => {
    expect(await callerOf(`bearer ${token({})}`)).toMatchObject({ clientId: null });
  });

  it.each([undefined, '', 'Bearer', 'Basic abc', 'Bearer a b'])('asks nobody about the header %s', async (header) => {
    expect(await callerOf(header)).toBeUndefined();
    expect(getUser).not.toHaveBeenCalled();
  });

  it('refuses a token the auth service does not accept', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error('expired') });
    expect(await callerOf(`Bearer ${token({ client_id: 'program-1' })}`)).toBeUndefined();
  });
});
