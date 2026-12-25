/**
 * The handler of contestant-admin for a project with no verified primary host, run in host mode with the Deno global stubbed and the two modules that import `npm:` packages, the clients and the mailer, replaced.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { handleRequest } from './handler.ts';

const PROJECT = '11111111-1111-1111-1111-111111111111';
const ENTITY = '22222222-2222-2222-2222-222222222222';
const USER = '33333333-3333-3333-3333-333333333333';

/** What the stubbed database holds, and the SQL functions the service-role client was asked for. */
const database = vi.hoisted(() => ({ host: null as string | null, status: 'active', asked: [] as Array<string> }));

vi.mock('../_shared/mailer.ts', () => ({ sendMail: async () => undefined }));

vi.mock('../_shared/clients.ts', () => ({
  authServiceAccess: () => ({ url: 'http://auth.test', apikey: 'key' }),
  publishableClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'caller' } }, error: null }) },
    rpc: async () => ({ data: true, error: null })
  }),
  secretClient: () => ({
    async rpc(name: string) {
      if (name === 'project_primary_host') return { data: database.host, error: null };
      database.asked.push(name);
      return { data: ANSWERS[name], error: null };
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { status: database.status }, error: null }) }) })
    })
  })
}));

/** What each read's SQL function answers. */
const ANSWERS: Record<string, unknown> = {
  admin_contestant_page: { rows: [], total: 0 },
  admin_contestant_ids: [],
  admin_contestant_account: { accounts: [], invitations: [] }
};

const ENVIRONMENT: Record<string, string> = {
  PROJECT_RESOLUTION: 'host',
  ADMIN_ORIGIN: 'https://admin.example.org',
  SITE_URL: 'https://example.org'
};

beforeAll(() => {
  vi.stubGlobal('Deno', { env: { get: (name: string) => ENVIRONMENT[name] } });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Ask the function for one operation on the project's candidate, as an authorised caller. */
async function ask(operation: string, fields: Record<string, unknown> = {}): Promise<Response> {
  database.asked = [];
  return handleRequest(
    new Request('http://functions.test/contestant-admin', {
      method: 'POST',
      headers: { Authorization: 'Bearer token' },
      body: JSON.stringify({ operation, project_id: PROJECT, entity_type: 'candidate', ...fields })
    })
  );
}

const READS: Array<[string, Record<string, unknown>, string]> = [
  ['list', {}, 'admin_contestant_page'],
  ['matches', {}, 'admin_contestant_ids'],
  ['account', { entity_id: ENTITY }, 'admin_contestant_account']
];

const LINKS: Array<[string, Record<string, unknown>]> = [
  ['send-link', { entity_id: ENTITY, user_id: USER }],
  ['copy-link', { entity_id: ENTITY, user_id: USER }],
  ['announce', { request_id: USER, entity_ids: [ENTITY] }],
  ['mailing-preview', { mailing_id: ENTITY }],
  ['mailing-test', { mailing_id: ENTITY }],
  [
    'mailing-start',
    { mailing_id: ENTITY, digest: '0'.repeat(32), updated_at: '2026-12-24T10:00:00+00:00', recipients: 1 }
  ]
];

describe('contestant-admin for a project with no verified primary host', () => {
  it.each(READS)('serves %s', async (operation, fields, asked) => {
    Object.assign(database, { host: null, status: 'active' });
    expect((await ask(operation, fields)).status).toBe(200);
    expect(database.asked).toEqual([asked]);
  });

  it.each(LINKS)('refuses %s as a bad request, asking the database nothing', async (operation, fields) => {
    Object.assign(database, { host: null, status: 'active' });
    const response = await ask(operation, fields);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: 'bad-request' });
    expect(database.asked).toEqual([]);
  });

  it.each([...READS, ...LINKS])('refuses %s of an archived project', async (operation, fields) => {
    Object.assign(database, { host: null, status: 'archived' });
    expect((await ask(operation, fields)).status).toBe(400);
    expect(database.asked).toEqual([]);
  });
});
