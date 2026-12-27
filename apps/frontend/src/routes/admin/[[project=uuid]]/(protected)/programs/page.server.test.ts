import { log } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actions, load } from './+page.server';

const { env, oauth, rpc } = vi.hoisted(() => ({
  rpc: vi.fn(),
  env: {} as Record<string, string | undefined>,
  oauth: {
    getAuthorizationDetails: vi.fn(),
    approveAuthorization: vi.fn(),
    denyAuthorization: vi.fn(),
    listGrants: vi.fn(),
    revokeGrant: vi.fn()
  }
}));
vi.mock('#lib/server/privateEnv.ts', () => ({ env }));

const ADMIN_GRANT = { scope: 'project', role: 'admin', scope_id: 'p-1' };
const REQUEST_URL = 'https://admin.example.com/admin/programs?authorization_id=abc';
const LIST_URL = 'https://admin.example.com/admin/programs';
const NOTHING = { request: null, choice: null, programs: null };
/** The answer of `get_user_projects`: one project whose content the user may read, and one where the user may not. */
const PROJECTS = [
  { project_id: 'p-1', name: 'First', permissions: ['project.read_entities'] },
  { project_id: 'p-2', name: 'Second', permissions: [] }
].map((project) => ({
  ...project,
  account_id: 'a',
  status: 'active',
  default_locale: 'en',
  role: { scope: 'project', role: 'admin' }
}));
/** What the user picks when the test is about something else. */
const CHOICE = { projectId: 'p-1', mode: 'read' };
const BACK = 'https://program.example.com/callback?code=1';

/** What the protected layout's load answers an administrator who must pass no gate. */
const ADMITTED = { admitted: true, gate: null } as object;

function event(
  url = REQUEST_URL,
  { grants = [ADMIN_GRANT] as Array<object> | null, form = {}, parent = async () => ADMITTED } = {}
) {
  const payload = Buffer.from(JSON.stringify({ grants })).toString('base64url');
  const body = new FormData();
  for (const [name, value] of Object.entries(form)) for (const one of [value].flat()) body.append(name, one as string);
  return {
    url: new URL(url),
    locals: {
      currentLocale: 'en',
      supabase: { auth: { oauth }, rpc },
      safeGetSession: async () => ({ session: grants && { access_token: `h.${payload}.s` } })
    },
    parent,
    request: { formData: async () => body },
    setHeaders: vi.fn()
  } as never;
}

/** An error Auth answers with, as its client reports it. */
function authError(status: number): Error {
  return Object.assign(new Error('refused'), { status });
}

/** The framing header the answer to an event carries. A second write of it is an error in SvelteKit. */
function framingOf(opened: ReturnType<typeof event>): unknown {
  const { setHeaders } = opened as { setHeaders: ReturnType<typeof vi.fn> };
  expect(setHeaders.mock.calls.length).toBeLessThanOrEqual(1);
  return setHeaders.mock.calls[0]?.[0]?.['x-frame-options'];
}

/** Answer the database's functions, each with success unless `answers` says otherwise. */
function answerRpcs(answers: Record<string, unknown>): void {
  const all: Record<string, unknown> = { get_user_projects: { data: PROJECTS, error: null }, ...answers };
  rpc.mockImplementation(async (name: string) => all[name] ?? { data: null, error: null });
}

function expectAuthNotAsked(): void {
  for (const call of [...Object.values(oauth), rpc]) expect(call).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  env.CONNECTED_PROGRAMS = 'true';
  answerRpcs({});
  oauth.getAuthorizationDetails.mockResolvedValue({
    data: {
      authorization_id: 'abc',
      redirect_uri: 'https://program.example.com/callback',
      client: { id: 'c-1', name: 'Helper' }
    },
    error: null
  });
});

describe('who may open the page', () => {
  it.each([undefined, '', 'false', '1'])('is absent, its actions included, with the switch at %s', async (value) => {
    env.CONNECTED_PROGRAMS = value;
    for (const run of [load, ...Object.values(actions)]) {
      const opened = event();
      await expect(run(opened)).rejects.toMatchObject({ status: 404 });
      expect(framingOf(opened)).toBe('DENY');
    }
    expectAuthNotAsked();
  });

  it('asks Auth nothing for a visitor the layout sends to the login page', async () => {
    const opened = event(REQUEST_URL, {
      grants: null,
      parent: async () => redirect(307, '/admin/login')
    });
    await expect(load(opened)).rejects.toMatchObject({ status: 307, location: '/admin/login' });
    expect(framingOf(opened)).toBe('DENY');
    expectAuthNotAsked();
  });

  it.each([
    ['whom the layout does not admit', { admitted: false }],
    ['at home in the Contestant App', { admitted: false, home: 'contestant' }],
    ['who must pass a gate first', { admitted: true, gate: 'setPassword' }]
  ])('shows nothing to a user %s, and asks Auth nothing', async (_who, layout) => {
    for (const url of [REQUEST_URL, LIST_URL])
      expect(await load(event(url, { parent: async () => layout }))).toEqual(NOTHING);
    expectAuthNotAsked();
  });

  it('takes no action from a visitor with no session', async () => {
    for (const action of Object.values(actions)) {
      const opened = event(REQUEST_URL, { grants: null });
      await expect(action(opened)).rejects.toMatchObject({ status: 403 });
      expect(framingOf(opened)).toBe('DENY');
    }
    expectAuthNotAsked();
  });

  it('takes no action from a user with no administrator grant', async () => {
    const grants = [{ scope: 'candidate', role: 'editor', scope_id: 'x' }];
    for (const action of Object.values(actions)) {
      const opened = event(REQUEST_URL, { grants, form: { id: 'c-1' } });
      await expect(action(opened)).rejects.toMatchObject({ status: 403 });
      expect(framingOf(opened)).toBe('DENY');
    }
    expectAuthNotAsked();
  });
});

describe('a program’s request', () => {
  it('is shown and not answered by opening the page, which no other site may frame', async () => {
    const opened = event();
    expect(await load(opened)).toMatchObject({
      request: { type: 'request', program: { name: 'Helper' }, returnsTo: 'program.example.com' },
      choice: { type: 'projects', projects: [{ id: 'p-1', name: 'First' }] }
    });
    expect((opened as { setHeaders: unknown }).setHeaders).toHaveBeenCalledWith({
      'content-security-policy': "frame-ancestors 'none'",
      'x-frame-options': 'DENY'
    });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
  });

  it('offers no project to a user whose access is to the whole deployment', async () => {
    const grants = [ADMIN_GRANT, { scope: 'global', role: 'admin' }];
    expect(await load(event(REQUEST_URL, { grants }))).toMatchObject({ choice: { type: 'tooWide' } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('is said to be unreadable when the user’s projects are', async () => {
    vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    answerRpcs({ get_user_projects: { data: null, error: { code: 'XX000' } } });
    expect(await load(event())).toMatchObject({ request: { type: 'failed' }, choice: null });
  });

  it.each([
    ['read', false],
    ['change', true],
    ['anything', false]
  ])('stores the chosen projects before it is allowed, with the mode %s', async (mode, canChange) => {
    oauth.approveAuthorization.mockImplementation(async () => {
      expect(rpc.mock.calls).toEqual([
        ['allow_program', { p_client_id: 'c-1', p_project_ids: ['p-1', 'p-3'], p_can_change: canChange }]
      ]);
      return { data: { redirect_url: BACK }, error: null };
    });
    const opened = event(REQUEST_URL, { form: { projectId: ['p-1', 'p-3'], mode } });
    await expect(actions.allow(opened)).rejects.toMatchObject({ status: 303, location: BACK });
    expect(framingOf(opened)).toBe('DENY');
    expect(oauth.approveAuthorization).toHaveBeenCalledWith('abc', { skipBrowserRedirect: true });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('is not allowed with no project chosen, and the chosen mode is kept', async () => {
    expect(await actions.allow(event(REQUEST_URL, { form: { mode: 'change' } }))).toMatchObject({
      status: 400,
      data: { noProjects: true, canChange: true }
    });
    expectAuthNotAsked();
  });

  it('is not allowed when the choice cannot be stored', async () => {
    answerRpcs({ allow_program: { data: null, error: { code: '42501' } } });
    expect(await actions.allow(event(REQUEST_URL, { form: CHOICE }))).toMatchObject({ status: 503 });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
  });

  it('leaves no stored choice behind when Auth does not take the answer', async () => {
    oauth.approveAuthorization.mockResolvedValue({ data: null, error: authError(500) });
    expect(await actions.allow(event(REQUEST_URL, { form: CHOICE }))).toMatchObject({ status: 503 });
    expect(rpc).toHaveBeenLastCalledWith('remove_allowed_program', { p_client_id: 'c-1' });
  });

  it('takes a refusal back to the program and stores nothing', async () => {
    oauth.denyAuthorization.mockResolvedValue({ data: { redirect_url: BACK }, error: null });
    const opened = event();
    await expect(actions.deny(opened)).rejects.toMatchObject({ status: 303, location: BACK });
    expect(framingOf(opened)).toBe('DENY');
    expect(oauth.denyAuthorization).toHaveBeenCalledWith('abc', { skipBrowserRedirect: true });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('leads straight back when the user allowed the program earlier', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: { redirect_url: BACK }, error: null });
    const opened = event();
    await expect(load(opened)).rejects.toMatchObject({ status: 303, location: BACK });
    expect(framingOf(opened)).toBe('DENY');
  });

  it.each([400, 404])('is gone when Auth answers %s', async (status) => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: authError(status) });
    expect(await load(event())).toMatchObject({ request: { type: 'gone' } });
    const form = CHOICE;
    expect(await actions.allow(event(REQUEST_URL, { form }))).toMatchObject({ status: 410 });
    oauth.denyAuthorization.mockResolvedValue({ data: null, error: authError(status) });
    expect(await actions.deny(event())).toMatchObject({ status: 410 });
    expect(log.error).not.toHaveBeenCalled();
  });

  it('is said to have failed, and the failure logged, when Auth answers anything else', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: authError(503) });
    expect(await load(event())).toMatchObject({ request: { type: 'failed' } });
    oauth.denyAuthorization.mockResolvedValue({ data: null, error: authError(500) });
    const opened = event();
    expect(await actions.deny(opened)).toMatchObject({ status: 503, data: { answered: false } });
    // The load that follows the answer sets the headers.
    expect(framingOf(opened)).toBeUndefined();
    expect(log.error).toHaveBeenCalledTimes(2);
  });

  it('is gone, and Auth is asked nothing, when its id could change the path of the call', async () => {
    const url = `${LIST_URL}?authorization_id=../../user`;
    expect(await load(event(url))).toEqual({ ...NOTHING, request: { type: 'gone' } });
    expect(await actions.allow(event(url))).toMatchObject({ status: 410 });
    expect(await actions.deny(event(url))).toMatchObject({ status: 410 });
    expectAuthNotAsked();
  });
});

describe('the programs allowed so far', () => {
  it('are listed with what each may do, or said to be unreadable', async () => {
    const clients = [
      { id: 'c-1', name: 'Helper' },
      { id: 'c-2', name: 'Other' }
    ];
    oauth.listGrants.mockResolvedValue({ data: clients.map((client) => ({ client })), error: null });
    const projects = [{ id: 'p-1', name: 'First', programs_on: true }];
    const choices = [{ client_id: 'c-1', name: 'Helper', can_change: true, projects }];
    answerRpcs({ list_allowed_programs: { data: choices, error: null } });
    expect(await load(event(LIST_URL))).toEqual({
      ...NOTHING,
      programs: [
        { ...clients[0], access: { projects, canChange: true } },
        { ...clients[1], access: null }
      ]
    });
    answerRpcs({ list_allowed_programs: { data: null, error: { code: 'XX000' } } });
    expect(await load(event(LIST_URL))).toMatchObject({ programs: null });
    answerRpcs({ list_allowed_programs: { data: [], error: null } });
    oauth.listGrants.mockResolvedValue({ data: null, error: new Error('down') });
    expect(await load(event(LIST_URL))).toMatchObject({ programs: null });
  });

  it('are removed one at a time, their access first', async () => {
    oauth.revokeGrant.mockImplementation(async () => {
      expect(rpc).toHaveBeenCalledWith('remove_allowed_program', { p_client_id: 'c-1' });
      return { data: {}, error: null };
    });
    expect(await actions.remove(event(LIST_URL, { form: { id: 'c-1' } }))).toEqual({ removed: true });
    expect(oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'c-1' });
    expect(await actions.remove(event(LIST_URL))).toMatchObject({ status: 400 });
  });

  it('are said not to be removed when either half of the removal fails', async () => {
    function remove() {
      return actions.remove(event(LIST_URL, { form: { id: 'c-1' } }));
    }
    oauth.revokeGrant.mockResolvedValue({ data: null, error: authError(500) });
    expect(await remove()).toMatchObject({ status: 500, data: { removed: false } });
    oauth.revokeGrant.mockClear();
    answerRpcs({ remove_allowed_program: { data: null, error: { code: 'XX000' } } });
    expect(await remove()).toMatchObject({ status: 500, data: { removed: false } });
    expect(oauth.revokeGrant).not.toHaveBeenCalled();
  });
});
