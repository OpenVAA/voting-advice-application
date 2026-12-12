/**
 * SupabaseAdminClient Auth-user primitives: listAuthUsers, registerEntityEditor and deleteAuthUser.
 *
 * The listing reads every page and fails on a failed page; a registration writes the editor grant and the terms-of-use acceptance of the client's project, and deletes the user again when either write fails.
 *
 * Pure I/O contract: `@supabase/supabase-js` is mocked and no database is contacted.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_USERS_PAGE_SIZE, SupabaseAdminClient } from '../src/supabaseAdminClient';

// Hoisted with the mock below, so the state exists before the client module is imported.
const mockState = vi.hoisted(() => {
  const state: {
    users: Array<{ id: string; email?: string }>;
    listUsersCalls: Array<{ page: number; perPage: number }>;
    listUsersError: { message: string } | null;
    created: Array<Record<string, unknown>>;
    deleted: Array<string>;
    inserts: Array<[string, Record<string, unknown>]>;
    upserts: Array<[string, Record<string, unknown>, Record<string, unknown>]>;
    insertError: { code?: string; message: string } | null;
    upsertError: { message: string } | null;
  } = {
    users: [],
    listUsersCalls: [],
    listUsersError: null,
    created: [],
    deleted: [],
    inserts: [],
    upserts: [],
    insertError: null,
    upsertError: null
  };
  return state;
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: {
      admin: {
        listUsers: vi.fn(async ({ page, perPage }: { page: number; perPage: number }) => {
          mockState.listUsersCalls.push({ page, perPage });
          if (mockState.listUsersError) return { data: { users: [] }, error: mockState.listUsersError };
          return { data: { users: mockState.users.slice((page - 1) * perPage, page * perPage) }, error: null };
        }),
        createUser: vi.fn(async (attributes: Record<string, unknown>) => {
          mockState.created.push(attributes);
          return { data: { user: { id: 'new-user' } }, error: null };
        }),
        deleteUser: vi.fn(async (id: string) => {
          mockState.deleted.push(id);
          return { data: {}, error: null };
        })
      }
    },
    from: vi.fn((table: string) => ({
      insert: vi.fn(async (row: Record<string, unknown>) => {
        mockState.inserts.push([table, row]);
        return { error: mockState.insertError };
      }),
      upsert: vi.fn(async (row: Record<string, unknown>, options: Record<string, unknown>) => {
        mockState.upserts.push([table, row, options]);
        return { error: mockState.upsertError };
      })
    }))
  }))
}));

const PROJECT_ID = '00000000-0000-0000-0000-0000000000aa';
const CANDIDATE_ID = '22222222-2222-4222-8222-222222222222';

function client(): SupabaseAdminClient {
  return new SupabaseAdminClient('http://127.0.0.1:54321', 'not-a-real-key', PROJECT_ID);
}

beforeEach(() => {
  mockState.users = [];
  mockState.listUsersCalls = [];
  mockState.listUsersError = null;
  mockState.created = [];
  mockState.deleted = [];
  mockState.inserts = [];
  mockState.upserts = [];
  mockState.insertError = null;
  mockState.upsertError = null;
});

describe('listAuthUsers', () => {
  it('reads page after page until a short page, and returns every user', async () => {
    mockState.users = Array.from({ length: AUTH_USERS_PAGE_SIZE * 2 + 1 }, (_, i) => ({
      id: `u-${i}`,
      email: `u-${i}@example.org`
    }));
    const users = await client().listAuthUsers();
    expect(users).toHaveLength(AUTH_USERS_PAGE_SIZE * 2 + 1);
    expect(mockState.listUsersCalls).toEqual([
      { page: 1, perPage: AUTH_USERS_PAGE_SIZE },
      { page: 2, perPage: AUTH_USERS_PAGE_SIZE },
      { page: 3, perPage: AUTH_USERS_PAGE_SIZE }
    ]);
  });

  it('fails when a page cannot be read, rather than reading it as no users', async () => {
    mockState.listUsersError = { message: 'boom' };
    await expect(client().listAuthUsers()).rejects.toThrow('listAuthUsers: listing the auth users failed: boom');
  });
});

describe('registerEntityEditor', () => {
  it("creates a confirmed user, makes it the candidate's editor and records the project's terms acceptance", async () => {
    const userId = await client().registerEntityEditor('load-207-0000@example.org', 'pw', CANDIDATE_ID);
    expect(userId).toBe('new-user');
    expect(mockState.created).toEqual([{ email: 'load-207-0000@example.org', password: 'pw', email_confirm: true }]);
    expect(mockState.inserts).toEqual([
      [
        'grants',
        { user_id: 'new-user', scope: 'entity', target_type: 'candidate', target_id: CANDIDATE_ID, role: 'editor' }
      ]
    ]);
    expect(mockState.upserts).toEqual([
      [
        'terms_of_use_acceptances',
        { user_id: 'new-user', project_id: PROJECT_ID },
        { onConflict: 'user_id,project_id', ignoreDuplicates: true }
      ]
    ]);
    expect(mockState.deleted).toEqual([]);
  });

  it('deletes the user again when the grant fails, and re-throws the cause', async () => {
    mockState.insertError = { message: 'denied' };
    await expect(client().registerEntityEditor('a@example.org', 'pw', CANDIDATE_ID)).rejects.toThrow(
      'registerEntityEditor: insert grant failed: denied'
    );
    expect(mockState.deleted).toEqual(['new-user']);
    expect(mockState.upserts).toEqual([]);
  });

  it('deletes the user again when the terms acceptance fails, and re-throws the cause', async () => {
    mockState.upsertError = { message: 'terms down' };
    await expect(client().registerEntityEditor('a@example.org', 'pw', CANDIDATE_ID)).rejects.toThrow(
      'registerEntityEditor: record terms-of-use acceptance failed: terms down'
    );
    expect(mockState.deleted).toEqual(['new-user']);
  });
});

describe('deleteAuthUser', () => {
  it('deletes the user', async () => {
    await client().deleteAuthUser('u-1');
    expect(mockState.deleted).toEqual(['u-1']);
  });
});
