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
const BACK = 'https://program.example.com/callback?code=1';

function event(url = REQUEST_URL, { grants = [ADMIN_GRANT] as Array<object> | null, form = {} } = {}) {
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
    request: { formData: async () => body },
    setHeaders: vi.fn()
  } as never;
}

beforeEach(() => {
  vi.resetAllMocks();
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
    await expect(load(event())).rejects.toMatchObject({ status: 404 });
    for (const action of Object.values(actions)) await expect(action(event())).rejects.toMatchObject({ status: 404 });
    for (const call of Object.values(oauth)) expect(call).not.toHaveBeenCalled();
  });

  it('sends a visitor with no session to the login page, and back to the request', async () => {
    await expect(load(event(REQUEST_URL, { grants: null }))).rejects.toMatchObject({
      status: 303,
      location: expect.stringMatching(/\/admin\/login\?redirectTo=admin%2Fprograms%3Fauthorization_id%3Dabc$/)
    });
  });

  it('turns away a user with no administrator grant, in the answer too', async () => {
    const grants = [{ scope: 'candidate', role: 'editor', scope_id: 'x' }];
    await expect(load(event(REQUEST_URL, { grants }))).rejects.toMatchObject({ status: 403 });
    await expect(actions.allow(event(REQUEST_URL, { grants }))).rejects.toMatchObject({ status: 403 });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
  });
});

describe('a program’s request', () => {
  it('is shown and not answered by opening the page, which no other site may frame', async () => {
    const opened = event();
    expect(await load(opened)).toMatchObject({
      request: { type: 'request', program: { name: 'Helper' }, returnsTo: 'program.example.com' }
    });
    expect((opened as { setHeaders: unknown }).setHeaders).toHaveBeenCalledWith(
      expect.objectContaining({ 'x-frame-options': 'DENY' })
    );
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
  });

  it.each([
    ['allow', oauth.approveAuthorization, oauth.denyAuthorization],
    ['deny', oauth.denyAuthorization, oauth.approveAuthorization]
  ] as const)('%s takes that answer back to the program', async (name, called, other) => {
    called.mockResolvedValue({ data: { redirect_url: BACK }, error: null });
    await expect(actions[name](event())).rejects.toMatchObject({ status: 303, location: BACK });
    expect(called).toHaveBeenCalledWith('abc', { skipBrowserRedirect: true });
    expect(other).not.toHaveBeenCalled();
  });

  it('leads straight back when the user allowed the program earlier', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: { redirect_url: BACK }, error: null });
    await expect(load(event())).rejects.toMatchObject({ status: 303, location: BACK });
  });

  it('says when it is gone', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: new Error('not found') });
    expect(await load(event())).toMatchObject({ request: { type: 'gone' } });
    oauth.approveAuthorization.mockResolvedValue({ data: null, error: new Error('not found') });
    expect(await actions.allow(event())).toMatchObject({ status: 410 });
  });
});

describe('the programs allowed so far', () => {
  const LIST_URL = 'https://admin.example.com/admin/programs';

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
