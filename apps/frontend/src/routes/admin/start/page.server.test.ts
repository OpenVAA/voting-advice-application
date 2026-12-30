import { isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountsPage, UserProject } from '@openvaa/app-shared';

const listAccounts = vi.hoisted(() => vi.fn());
const createProject = vi.hoisted(() => vi.fn());
const getSubdomainAvailability = vi.hoisted(() => vi.fn());
const createAccountAdminWriter = vi.hoisted(() => vi.fn());
const listCallerProjects = vi.hoisted(() => vi.fn());
const getSecondFactor = vi.hoisted(() => vi.fn());

vi.mock('#lib/api/adminWriter.ts', () => ({ createAccountAdminWriter, listCallerProjects }));
vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter: () => ({ getSecondFactor }) }));
vi.mock('#lib/i18n/index.ts', async (original) => ({ ...(await original<object>()), t: (key: string) => key }));

const { actions, load } = await import('./+page.server');

const PROJECT = '00000000-0000-4000-8000-000000000001';
const CLIENT = { id: 'request-client' };
const REACHED: Partial<UserProject> = {
  project_id: PROJECT,
  name: 'P',
  status: 'active',
  role: { scope: 'project', role: 'editor' }
};

type Event = Parameters<typeof load>[0];

function makeEvent({
  session = {},
  projectId,
  form = {}
}: { session?: object | null; projectId?: string; form?: Record<string, string> } = {}): Event {
  const body = new FormData();
  for (const [name, value] of Object.entries(form)) body.set(name, value);
  // reason: only the members the load and the action touch
  return {
    fetch: vi.fn(),
    locals: { safeGetSession: async () => ({ session, user: session }), supabase: CLIENT, projectId },
    request: { formData: async () => body }
  } as unknown as Event;
}

function account(id: string, over: Partial<AccountsPage['rows'][number]> = {}): AccountsPage['rows'][number] {
  return {
    id,
    name: `Account ${id}`,
    created_at: '2026-12-01T10:00:00+00:00',
    limits: { max_projects: 1 },
    max_projects: 1,
    max_archived_projects: null,
    max_storage_bytes: null,
    max_daily_mails: null,
    allowed_features: null,
    stored_bytes: 0,
    daily_mails: 0,
    suspensions: [],
    projects: { active: 0, suspended: 0, archived: 0 },
    ...over
  };
}

async function redirectOf(run: Promise<unknown>): Promise<string> {
  const thrown = await run.then(
    () => undefined,
    (e: unknown) => e
  );
  if (!isRedirect(thrown)) throw new Error('no redirect');
  return thrown.location;
}

beforeEach(() => {
  vi.resetAllMocks();
  createAccountAdminWriter.mockReturnValue({ listAccounts, createProject, getSubdomainAvailability });
  listCallerProjects.mockResolvedValue({ type: 'success', projects: [] });
  getSecondFactor.mockResolvedValue({ enrolled: true, owed: false, required: true });
  listAccounts.mockResolvedValue({
    type: 'success',
    page: { rows: [account('a')], total: 1, may_operate: false, tenant_zone: 'example.org' }
  });
});

describe('the load of the start page', () => {
  it('answers the accounts with room for a project, on the request’s own client', async () => {
    listAccounts.mockResolvedValue({
      type: 'success',
      page: {
        rows: [
          account('a'),
          account('b', { max_projects: null }),
          account('c', { max_projects: 0 }),
          account('d', { suspensions: ['billing'] })
        ],
        total: 4,
        may_operate: false,
        tenant_zone: 'example.org'
      }
    });
    await expect(load(makeEvent())).resolves.toEqual({
      accounts: [
        { id: 'a', name: 'Account a' },
        { id: 'b', name: 'Account b' }
      ],
      blocked: null,
      tenantZone: 'example.org'
    });
    expect(createAccountAdminWriter).toHaveBeenCalledWith(
      expect.objectContaining({ locals: expect.objectContaining({ supabase: CLIENT }) })
    );
  });

  it.each([
    ['no-account', []],
    ['suspended', [account('a', { max_projects: 0 }), account('b', { suspensions: ['billing'] })]],
    ['no-room', [account('a', { max_projects: 0, suspensions: ['billing'] })]]
  ])('says why the caller can create no project: %s', async (blocked, rows) => {
    listAccounts.mockResolvedValue({
      type: 'success',
      page: { rows, total: rows.length, may_operate: true, tenant_zone: 'example.org' }
    });
    await expect(load(makeEvent())).resolves.toEqual({ accounts: [], blocked, tenantZone: 'example.org' });
  });

  it('sends a caller with no session to the login page', async () => {
    await expect(redirectOf(load(makeEvent({ session: null })))).resolves.toBe('/admin/login');
    expect(listAccounts).not.toHaveBeenCalled();
  });

  it('sends a caller whose request names a project, or who reaches one, to the Admin home', async () => {
    await expect(redirectOf(load(makeEvent({ projectId: PROJECT })))).resolves.toBe('/admin');
    listCallerProjects.mockResolvedValue({ type: 'success', projects: [REACHED] });
    await expect(redirectOf(load(makeEvent()))).resolves.toBe('/admin');
  });

  it('sends a caller who administers no account any more to the Admin home, which refuses them', async () => {
    listAccounts.mockResolvedValue({
      type: 'success',
      page: { rows: [], total: 0, may_operate: false, tenant_zone: null }
    });
    await expect(redirectOf(load(makeEvent()))).resolves.toBe('/admin');
  });

  it('sends a caller whose session owes a second factor to the Admin home, which asks for it, before the accounts are read', async () => {
    getSecondFactor.mockResolvedValue({ enrolled: false, owed: true, required: true });
    await expect(redirectOf(load(makeEvent()))).resolves.toBe('/admin');
    expect(listAccounts).not.toHaveBeenCalled();
  });

  it('answers a failed read with a 503', async () => {
    listAccounts.mockResolvedValue({ type: 'failure' });
    const thrown = await load(makeEvent()).catch((e: unknown) => e);
    expect(isHttpError(thrown) && thrown.status).toBe(503);
  });

  it('answers a failed read of the second factor with a 503', async () => {
    getSecondFactor.mockRejectedValue(new Error('no answer'));
    const thrown = await load(makeEvent()).catch((e: unknown) => e);
    expect(isHttpError(thrown) && thrown.status).toBe(503);
    expect(listAccounts).not.toHaveBeenCalled();
  });
});

describe('the action that creates the project', () => {
  const FORM = { account: 'a', name: ' First ', subdomain: 'First', defaultLocale: 'fi' };

  it('creates the project and opens it', async () => {
    createProject.mockResolvedValue({ type: 'success', projectId: PROJECT });
    await expect(redirectOf(actions.create(makeEvent({ form: FORM })))).resolves.toBe(`/admin/${PROJECT}`);
    expect(createProject).toHaveBeenCalledWith({
      accountId: 'a',
      name: 'First',
      subdomain: 'first',
      defaultLocale: 'fi'
    });
  });

  it('refuses with what was typed when the account has no room and the caller still reaches no project', async () => {
    createProject.mockResolvedValue({ type: 'project-limit' });
    await expect(actions.create(makeEvent({ form: FORM }))).resolves.toMatchObject({
      status: 400,
      data: {
        reason: 'project-limit',
        values: { accountId: 'a', name: 'First', subdomain: 'First', defaultLocale: 'fi' }
      }
    });
  });

  it('leads to the Admin home when the account has no room and the caller reaches a project by now', async () => {
    createProject.mockResolvedValue({ type: 'project-limit' });
    listCallerProjects.mockResolvedValue({ type: 'success', projects: [REACHED] });
    await expect(redirectOf(actions.create(makeEvent({ form: FORM })))).resolves.toBe('/admin');
  });

  it('sends no subdomain when the form has none', async () => {
    createProject.mockResolvedValue({ type: 'success', projectId: PROJECT });
    const { subdomain: _, ...form } = FORM;
    await redirectOf(actions.create(makeEvent({ form })));
    expect(createProject).toHaveBeenCalledWith({ accountId: 'a', name: 'First', defaultLocale: 'fi' });
  });

  it('creates nothing without a session or a name', async () => {
    await expect(redirectOf(actions.create(makeEvent({ session: null, form: FORM })))).resolves.toBe('/admin/login');
    await expect(actions.create(makeEvent({ form: { ...FORM, name: ' ' } }))).resolves.toMatchObject({
      status: 400,
      data: { reason: 'blank-name', values: { subdomain: FORM.subdomain } }
    });
    expect(createProject).not.toHaveBeenCalled();
  });

  it.each([
    ['host-taken', 400, 'host-taken'],
    ['forbidden', 403, 'forbidden'],
    ['not-found', 403, 'forbidden'],
    ['failure', 500, undefined]
  ])('answers %s with %i and the reason %s', async (type, status, reason) => {
    createProject.mockResolvedValue({ type });
    await expect(actions.create(makeEvent({ form: FORM }))).resolves.toMatchObject({ status, data: { reason } });
  });
});

describe('the action that checks a subdomain', () => {
  const FORM = { account: 'a', subdomain: ' vote ' };

  it('answers whether it is free, and nothing without a session', async () => {
    getSubdomainAvailability.mockResolvedValue({ type: 'success', availability: 'host-taken' });
    await expect(actions.checkSubdomain(makeEvent({ session: null, form: FORM }))).resolves.toMatchObject({
      status: 401
    });
    expect(getSubdomainAvailability).not.toHaveBeenCalled();
    await expect(actions.checkSubdomain(makeEvent({ form: FORM }))).resolves.toEqual({ availability: 'host-taken' });
    expect(getSubdomainAvailability).toHaveBeenCalledWith('a', 'vote');
  });

  it.each([
    ['forbidden', 403],
    ['failure', 500]
  ])('answers %s with %i', async (type, status) => {
    getSubdomainAvailability.mockResolvedValue({ type });
    await expect(actions.checkSubdomain(makeEvent({ form: FORM }))).resolves.toMatchObject({ status });
  });
});
