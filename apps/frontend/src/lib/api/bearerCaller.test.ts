import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readSettings } from '#lib/server/admin/settingsReading.ts';
import { readBearerCaller } from './bearerCaller';
import type * as AdminWriterModule from './adminWriter';
import type { AdapterSource } from './dataProvider';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';

const { env, getUser, rpc, locales, forget, createWriter, createSupabaseJobClient } = vi.hoisted(() => {
  const getUser = vi.fn();
  const rpc = vi.fn();
  return {
    env: {} as Record<string, string | undefined>,
    getUser,
    rpc,
    locales: vi.fn(),
    forget: vi.fn(),
    createWriter: vi.fn(),
    createSupabaseJobClient: vi.fn(() => ({ auth: { getUser }, rpc }))
  };
});
vi.mock('#lib/server/privateEnv.ts', () => ({ env }));
vi.mock('#lib/server/i18n/readProjectLocales.ts', () => ({ readProjectLocales: locales }));
vi.mock('#lib/server/i18n/projectLocales.ts', () => ({ projectLocales: { forget } }));
vi.mock('./adminWriter', async (importOriginal) => {
  const actual = await importOriginal<typeof AdminWriterModule>();
  return {
    ...actual,
    createAdminWriter: (source: AdapterSource) => createWriter(source) ?? actual.createAdminWriter(source),
    // The reads are stubbed; a save goes to the client the writer was made with.
    createPreviewingAdminWriter: (source: AdapterSource) =>
      Object.assign(actual.createPreviewingAdminWriter(source), EMPTY_PROJECT)
  };
});
vi.mock('#lib/supabase/job.ts', () => ({ createSupabaseJobClient }));

/** The reads of a project without settings of its own. */
const EMPTY_PROJECT = {
  listCollectionRows: async () => ({ type: 'success', rows: [] }),
  listQuestionsAndCategories: async () => ({ type: 'success', questions: [], categories: [] }),
  getStoredSettings: async () => ({ type: 'success', settings: {} }),
  getNominatedTypes: async () => ({
    type: 'success',
    nominated: { candidate: true, organization: true, alliance: true }
  })
};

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
  createWriter.mockReset();
  env.CONNECTED_PROGRAMS = 'true';
  env.CONNECTED_PROGRAMS_SECRET = 'the-secret';
  getUser.mockResolvedValue({ data: { user: { id: 'u-1' } }, error: null });
  answerCalls({});
});

/** Answers each function of the database by its name; the count of calls admits the call unless told otherwise. */
function answerCalls(answers: Record<string, { data?: unknown; error?: { code: string } }>) {
  rpc.mockImplementation(async (name: string) => ({
    data: null,
    error: null,
    ...{ count_program_call: { data: true }, ...answers }[name]
  }));
}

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

describe('the count of a program’s calls', () => {
  const PROGRAM = `Bearer ${token({ client_id: 'program-1' })}`;

  it('is not kept of the user’s own sign-in', async () => {
    await callerOf(`Bearer ${token({})}`);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('answers 429 past the limit', async () => {
    answerCalls({ count_program_call: { data: false } });
    await expect(callerOf(PROGRAM)).rejects.toMatchObject({ status: 429 });
  });

  it('refuses a program that the user lets reach nothing', async () => {
    answerCalls({ count_program_call: { error: { code: '42501' } } });
    expect(await callerOf(PROGRAM)).toBeUndefined();
  });

  it('throws when a call cannot be counted', async () => {
    answerCalls({ count_program_call: { error: { code: '57014' } } });
    await expect(callerOf(PROGRAM)).rejects.toThrow('57014');
  });
});

describe('a caller', () => {
  async function caller() {
    return (await callerOf(`Bearer ${token({ client_id: 'program-1' })}`))!;
  }

  it('is told its projects, those closed to programs among them', async () => {
    const projects = [{ id: PROJECT_ID, name: 'First', programs_on: false, can_change: true, must_allow_again: false }];
    answerCalls({ list_program_projects: { data: projects } });
    expect(await (await caller()).listProgramProjects()).toEqual(projects);
    expect(rpc).toHaveBeenLastCalledWith('list_program_projects');
  });

  it('runs a Command that reads, in the project it names and in that project’s languages', async () => {
    locales.mockResolvedValue(['fi', 'sv']);
    const listCollectionRows = vi.fn(async () => ({
      type: 'success',
      rows: []
    }));
    createWriter.mockReturnValue({ listCollectionRows, getProjectName: async () => 'First' });
    const result = await (await caller()).runCommand(PROJECT_ID, 'exportRows', { transfer: 'structure' });
    expect(result).toMatchObject({ type: 'success', data: { type: 'exported', projectName: 'First' } });
    expect(locales).toHaveBeenCalledExactlyOnceWith(PROJECT_ID);
    expect(createWriter).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ projectId: PROJECT_ID }));
  });

  it.each(['commitImport', 'startMailing', 'allowProgram', 'revealIdentifier', 'findContestants'] as const)(
    'is refused the Command %s',
    async (name) => {
      locales.mockResolvedValue(['en']);
      expect(await (await caller()).runCommand(PROJECT_ID, name, {})).toMatchObject({ type: 'failure', status: 403 });
    }
  );

  it('is answered an error when the project’s languages could not be read', async () => {
    locales.mockResolvedValue(undefined);
    expect(await (await caller()).runCommand(PROJECT_ID, 'exportRows', { transfer: 'structure' })).toMatchObject({
      type: 'error',
      status: 500
    });
  });
});

describe('a program’s changes', () => {
  const VALUES = { 'matching.minimumAnswers': 7 };

  async function preview(saved: { data?: unknown; error?: { code: string } }, values: object = VALUES) {
    answerCalls({ save_program_preview: saved });
    locales.mockResolvedValue(['en']);
    const caller = (await callerOf(`Bearer ${token({ client_id: 'program-1' })}`))!;
    const read = await readSettings(EMPTY_PROJECT as unknown as Parameters<typeof readSettings>[0], 'matching');
    const { version } = read as Extract<typeof read, { type: 'read' }>;
    return caller.previewCommand(PROJECT_ID, 'saveSettings', { group: 'matching', values, expectedVersion: version });
  }

  it('are previewed with a writer that writes nothing', async () => {
    expect(await preview({ data: { id: 'v-1', result: null } })).toEqual({
      type: 'previewed',
      previewId: 'v-1',
      data: { type: 'saved' }
    });
    expect(rpc).toHaveBeenLastCalledWith('save_program_preview', expect.objectContaining({ p_project_id: PROJECT_ID }));
  });

  it('are none when nothing differs', async () => {
    expect(await preview({}, {})).toEqual({ type: 'unchanged' });
  });

  it('are refused with the Command’s own reason, as too large, or as a change of opinions', async () => {
    expect(await preview({ error: { code: '42501' } })).toMatchObject({ type: 'refused', result: { status: 403 } });
    expect(await preview({ error: { code: '54000' } })).toEqual({ type: 'tooLarge' });
    expect(await preview({ error: { code: 'OV024' } })).toEqual({ type: 'changesOpinions' });
  });

  it('are not previewed for any other Command', async () => {
    locales.mockResolvedValue(['en']);
    const caller = (await callerOf(`Bearer ${token({ client_id: 'program-1' })}`))!;
    expect(await caller.previewCommand(PROJECT_ID, 'startMailing' as never, {})).toMatchObject({
      type: 'refused',
      result: { status: 403 }
    });
  });

  it.each([
    ['a user’s own token', {}],
    ['a program’s token', { client_id: 'program-1' }]
  ])('are not previewed for an import of one collection, asked with %s', async (_whose, claims) => {
    answerCalls({ admin_import_questions: { data: { created: 1, updated: 0 } } });
    locales.mockResolvedValue(['en']);
    const caller = (await callerOf(`Bearer ${token(claims)}`))!;
    const payload = { transfer: 'questions', patch: {}, versions: [], confirmed: [] };
    expect(await caller.previewCommand(PROJECT_ID, 'commitImport', payload)).toMatchObject({
      type: 'refused',
      result: { type: 'failure', status: 403 }
    });
    expect(rpc).not.toHaveBeenCalledWith('admin_import_questions', expect.anything());
  });

  it('are not previewed with a user’s own token', async () => {
    locales.mockResolvedValue(['en']);
    const caller = (await callerOf(`Bearer ${token({})}`))!;
    const payload = { transfer: 'project', patch: {}, versions: [], confirmed: [] };
    expect(await caller.previewCommand(PROJECT_ID, 'commitImport', payload)).toMatchObject({
      type: 'refused',
      result: { status: 403 }
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['admin_save_project_settings', 1],
    ['admin_save_app_settings', 0]
  ])('of %s have the languages read anew %i times', async (change, times) => {
    answerCalls({ apply_program_preview: { data: { change, result: null } } });
    const caller = (await callerOf(`Bearer ${token({ client_id: 'program-1' })}`))!;
    expect(await caller.applyPreview(PROJECT_ID, 'v-1')).toMatchObject({ type: 'applied' });
    expect(forget).toHaveBeenCalledTimes(times);
  });
});
