import { log } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actions, load } from './+page.server';

const { env, oauth } = vi.hoisted(() => ({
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
const BACK = 'https://program.example.com/callback?code=1';

/** What the protected layout's load answers an administrator who must pass no gate. */
const ADMITTED = { admitted: true, gate: null } as object;

function event(
  url = REQUEST_URL,
  { grants = [ADMIN_GRANT] as Array<object> | null, form = {}, parent = async () => ADMITTED } = {}
) {
  const payload = Buffer.from(JSON.stringify({ grants })).toString('base64url');
  const body = new FormData();
  for (const [name, value] of Object.entries(form)) body.set(name, value as string);
  return {
    url: new URL(url),
    locals: {
      currentLocale: 'en',
      supabase: { auth: { oauth } },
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

function expectAuthNotAsked(): void {
  for (const call of Object.values(oauth)) expect(call).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  env.CONNECTED_PROGRAMS = 'true';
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
      expect(await load(event(url, { parent: async () => layout }))).toEqual({ request: null, programs: null });
    expectAuthNotAsked();
  });

  it('takes no action from a visitor with no session, and leads back to the request', async () => {
    for (const action of Object.values(actions)) {
      const opened = event(REQUEST_URL, { grants: null });
      await expect(action(opened)).rejects.toMatchObject({
        status: 303,
        location: expect.stringMatching(/\/admin\/login\?redirectTo=admin%2Fprograms%3Fauthorization_id%3Dabc$/)
      });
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
      request: { type: 'request', program: { name: 'Helper' }, returnsTo: 'program.example.com' }
    });
    expect((opened as { setHeaders: unknown }).setHeaders).toHaveBeenCalledWith({
      'content-security-policy': "frame-ancestors 'none'",
      'x-frame-options': 'DENY'
    });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
  });

  it.each([
    ['allow', oauth.approveAuthorization, oauth.denyAuthorization],
    ['deny', oauth.denyAuthorization, oauth.approveAuthorization]
  ] as const)('%s takes that answer back to the program', async (name, called, other) => {
    called.mockResolvedValue({ data: { redirect_url: BACK }, error: null });
    const opened = event();
    await expect(actions[name](opened)).rejects.toMatchObject({ status: 303, location: BACK });
    expect(framingOf(opened)).toBe('DENY');
    expect(called).toHaveBeenCalledWith('abc', { skipBrowserRedirect: true });
    expect(other).not.toHaveBeenCalled();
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
    oauth.approveAuthorization.mockResolvedValue({ data: null, error: authError(status) });
    expect(await actions.allow(event())).toMatchObject({ status: 410 });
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
    expect(await load(event(url))).toEqual({ request: { type: 'gone' }, programs: null });
    expect(await actions.allow(event(url))).toMatchObject({ status: 410 });
    expect(await actions.deny(event(url))).toMatchObject({ status: 410 });
    expectAuthNotAsked();
  });
});

describe('the programs allowed so far', () => {
  it('are listed, or said to be unreadable', async () => {
    oauth.listGrants.mockResolvedValue({ data: [{ client: { id: 'c-1', name: 'Helper' } }], error: null });
    expect(await load(event(LIST_URL))).toMatchObject({ request: null, programs: [{ id: 'c-1', name: 'Helper' }] });
    oauth.listGrants.mockResolvedValue({ data: null, error: new Error('down') });
    expect(await load(event(LIST_URL))).toMatchObject({ programs: null });
  });

  it('are removed one at a time', async () => {
    oauth.revokeGrant.mockResolvedValue({ data: {}, error: null });
    expect(await actions.remove(event(LIST_URL, { form: { id: 'c-1' } }))).toEqual({ removed: true });
    expect(oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'c-1' });
    expect(await actions.remove(event(LIST_URL))).toMatchObject({ status: 400 });
  });
});
