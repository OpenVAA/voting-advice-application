import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readBearerCaller } from './bearerCaller';

const { env, getUser, rpc, locales, createWriter, createSupabaseJobClient } = vi.hoisted(() => {
  const getUser = vi.fn();
  const rpc = vi.fn();
  return {
    env: {} as Record<string, string | undefined>,
    getUser,
    rpc,
    locales: vi.fn(),
    createWriter: vi.fn(),
    createSupabaseJobClient: vi.fn(() => ({ auth: { getUser }, rpc }))
  };
});
vi.mock('#lib/server/privateEnv.ts', () => ({ env }));
vi.mock('#lib/server/i18n/readProjectLocales.ts', () => ({ readProjectLocales: locales }));
vi.mock('./adminWriter', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createAdminWriter: createWriter
}));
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

describe('a caller', () => {
  async function caller() {
    return (await callerOf(`Bearer ${token({ client_id: 'program-1' })}`))!;
  }

  it('is told its projects, those closed to programs among them', async () => {
    const projects = [{ id: 'p-1', name: 'First', open: false }];
    rpc.mockResolvedValue({ data: projects, error: null });
    expect(await (await caller()).listProgramProjects()).toEqual(projects);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('list_program_projects');
  });

  it('runs a Command that reads, in the project it names and in that project’s languages', async () => {
    locales.mockResolvedValue(['fi', 'sv']);
    const listCollectionRows = vi.fn(async () => ({
      type: 'success',
      rows: []
    }));
    createWriter.mockReturnValue({ listCollectionRows, getProjectName: async () => 'First' });
    const result = await (await caller()).runCommand('p-1', 'exportRows', { transfer: 'structure' });
    expect(result).toMatchObject({ type: 'success', data: { type: 'exported', projectName: 'First' } });
    expect(locales).toHaveBeenCalledExactlyOnceWith('p-1');
    expect(createWriter).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ projectId: 'p-1' }));
  });

  it.each(['commitImport', 'startMailing', 'allowProgram', 'revealIdentifier', 'findContestants'] as const)(
    'is refused the Command %s',
    async (name) => {
      locales.mockResolvedValue(['en']);
      expect(await (await caller()).runCommand('p-1', name, {})).toMatchObject({ type: 'failure', status: 403 });
    }
  );

  it('is answered an error when the project’s languages could not be read', async () => {
    locales.mockResolvedValue(undefined);
    expect(await (await caller()).runCommand('p-1', 'exportRows', { transfer: 'structure' })).toMatchObject({
      type: 'error',
      status: 500
    });
  });
});
