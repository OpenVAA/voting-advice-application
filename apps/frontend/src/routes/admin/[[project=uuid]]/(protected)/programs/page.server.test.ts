import { log } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

const { env, oauth, rpc } = vi.hoisted(() => ({
  rpc: vi.fn(),
  env: {} as Record<string, string | undefined>,
  oauth: {
    getAuthorizationDetails: vi.fn(),
    listGrants: vi.fn()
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
const BACK = 'https://program.example.com/callback?code=1';

/** What the protected layout's load answers an administrator who must pass no gate. */
const ADMITTED = { admitted: true, gate: null } as object;

function event(
  url = REQUEST_URL,
  { grants = [ADMIN_GRANT] as Array<object> | null, parent = async () => ADMITTED } = {}
) {
  const payload = Buffer.from(JSON.stringify({ grants })).toString('base64url');
  return {
    url: new URL(url),
    locals: {
      currentLocale: 'en',
      supabase: { auth: { oauth }, rpc },
      safeGetSession: async () => ({ session: grants && { access_token: `h.${payload}.s` } })
    },
    parent,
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
  it.each([undefined, '', 'false', '1'])('is absent with the switch at %s', async (value) => {
    env.CONNECTED_PROGRAMS = value;
    const opened = event();
    await expect(load(opened)).rejects.toMatchObject({ status: 404 });
    expect(framingOf(opened)).toBe('DENY');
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
});

describe('a program’s request', () => {
  it('is shown by opening the page, which no other site may frame', async () => {
    const opened = event();
    expect(await load(opened)).toMatchObject({
      request: { type: 'request', program: { name: 'Helper' }, returnsTo: 'program.example.com' },
      choice: { type: 'projects', projects: [{ id: 'p-1', name: 'First' }] }
    });
    expect((opened as { setHeaders: unknown }).setHeaders).toHaveBeenCalledWith({
      'content-security-policy': "frame-ancestors 'none'",
      'x-frame-options': 'DENY'
    });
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

  it('leads straight back when the user allowed the program earlier', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: { redirect_url: BACK }, error: null });
    const opened = event();
    await expect(load(opened)).rejects.toMatchObject({ status: 303, location: BACK });
    expect(framingOf(opened)).toBe('DENY');
  });

  it.each([400, 404])('is gone when Auth answers %s', async (status) => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: authError(status) });
    expect(await load(event())).toMatchObject({ request: { type: 'gone' } });
    expect(log.error).not.toHaveBeenCalled();
  });

  it('is said to have failed, and the failure logged, when Auth answers anything else', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: authError(503) });
    expect(await load(event())).toMatchObject({ request: { type: 'failed' } });
    expect(log.error).toHaveBeenCalledTimes(1);
  });

  it('is gone, and Auth is asked nothing, when its id could change the path of the call', async () => {
    const url = `${LIST_URL}?authorization_id=../../user`;
    expect(await load(event(url))).toEqual({ ...NOTHING, request: { type: 'gone' } });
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
});
