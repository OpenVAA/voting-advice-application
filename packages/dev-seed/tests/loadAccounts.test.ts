/**
 * The load-test account tooling over a fake narrow client: no network.
 *
 * Covers account creation and its compensation, sign-in link tokens, the project-scoped account teardown, dropping the load project and the clean read-back. The paging of the Auth-user listing and the rollback of a failed registration are the admin client's, tested in `supabaseAdminClient.accounts.test.ts`.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  accountEmail,
  runCreate,
  runDropProject,
  runEnsureProject,
  runTeardown,
  runVerifyClean
} from '../src/loadAccounts';
import type { CreateOptions, LoadAccountsClient, LoadQuestionRow } from '../src/loadAccounts';

const LOAD_PROJECT = '7d1f6a2e-5b3c-4e8a-9f10-2b4c6d8e0a1b';
const DEFAULT_PROJECT = '00000000-0000-0000-0000-000000000001';
const E2E_PROJECT = '00000000-0000-0000-0000-0000000000e2';
const PASSWORD = 'not-a-real-password-123';

interface FakeUser {
  id: string;
  email?: string;
}

interface FakeState {
  candidates: Array<{ id: string; external_id: string }>;
  questions: Array<LoadQuestionRow>;
  users: Array<FakeUser>;
  registered: Array<{ email: string; password: string; candidateId: string }>;
  deletedUsers: Array<string>;
  /** The editor grants: which user edits which candidate. */
  grants: Array<{ userId: string; candidateId: string }>;
  links: Array<string>;
  listUsersCalls: number;
  editorReads: Array<string>;
}

function makeFake(
  overrides: Partial<LoadAccountsClient> = {},
  seed: Partial<FakeState> = {}
): { client: LoadAccountsClient; state: FakeState } {
  const state: FakeState = {
    candidates: Array.from({ length: 5 }, (_, i) => ({ id: `cand-${i}`, external_id: `load_cand_${i}` })),
    questions: [
      { id: 'q-op-1', external_id: 'load_q_opinion_1', category_type: 'opinion', long_text: false },
      { id: 'q-op-2', external_id: 'load_q_opinion_2', category_type: 'opinion', long_text: false },
      { id: 'q-bio', external_id: 'load_q_info_biography', category_type: 'info', long_text: true },
      { id: 'q-motto', external_id: 'load_q_info_motto', category_type: 'info', long_text: false }
    ],
    users: [],
    registered: [],
    deletedUsers: [],
    grants: [],
    links: [],
    listUsersCalls: 0,
    editorReads: [],
    ...seed
  };
  let nextUser = 0;
  const client: LoadAccountsClient = {
    ensureProject: vi.fn(async () => undefined),
    listLoadCandidates: vi.fn(async () => state.candidates),
    readLoadContest: vi.fn(async () => ({ electionId: 'el-1', constituencyId: 'con-1' })),
    listLoadQuestions: vi.fn(async () => state.questions),
    registerEditor: vi.fn(async (email: string, password: string, candidateId: string) => {
      state.registered.push({ email, password, candidateId });
      const user = { id: `user-${nextUser++}`, email };
      state.users.push(user);
      state.grants.push({ userId: user.id, candidateId });
      return user.id;
    }),
    deleteUser: vi.fn(async (id: string) => {
      state.deletedUsers.push(id);
      state.users = state.users.filter((user) => user.id !== id);
      state.grants = state.grants.filter((grant) => grant.userId !== id);
    }),
    listUsers: vi.fn(async () => {
      state.listUsersCalls += 1;
      return [...state.users];
    }),
    listLoadEditorUserIds: vi.fn(async (projectId: string) => {
      state.editorReads.push(projectId);
      const candidateIds = new Set(state.candidates.map((candidate) => candidate.id));
      return new Set(state.grants.filter((grant) => candidateIds.has(grant.candidateId)).map((grant) => grant.userId));
    }),
    generateSignInLink: vi.fn(async (email: string) => {
      state.links.push(email);
      return { tokenHash: `hash-of-${email}`, linkType: 'magiclink' };
    }),
    deleteProjectRow: vi.fn(async () => 1),
    countLoadCandidates: vi.fn(async () => 0),
    projectExists: vi.fn(async () => false),
    ...overrides
  };
  return { client, state };
}

function createOptions(overrides: Partial<CreateOptions> = {}): CreateOptions {
  return {
    projectId: LOAD_PROJECT,
    count: 3,
    prefix: 'load-207-',
    domain: 'example.org',
    password: PASSWORD,
    ...overrides
  };
}

describe('accountEmail', () => {
  it('numbers the address with four digits under the prefix', () => {
    expect(accountEmail('load-207-', 7, 'example.org')).toBe('load-207-0007@example.org');
    expect(accountEmail('load-207-', 4999, 'example.org')).toBe('load-207-4999@example.org');
  });
});

describe('runCreate', () => {
  it('registers one editor per candidate, and returns the accounts file', async () => {
    const { client, state } = makeFake();
    const file = await runCreate(createOptions(), client);

    expect(state.registered).toEqual([
      { email: 'load-207-0000@example.org', password: PASSWORD, candidateId: 'cand-0' },
      { email: 'load-207-0001@example.org', password: PASSWORD, candidateId: 'cand-1' },
      { email: 'load-207-0002@example.org', password: PASSWORD, candidateId: 'cand-2' }
    ]);
    expect(state.links).toEqual([]);

    expect(file).toEqual({
      projectId: LOAD_PROJECT,
      electionId: 'el-1',
      constituencyId: 'con-1',
      questions: { opinion: ['q-op-1', 'q-op-2'], infoLongText: ['q-bio'], info: ['q-motto'] },
      accounts: [
        { email: 'load-207-0000@example.org', entityId: 'cand-0' },
        { email: 'load-207-0001@example.org', entityId: 'cand-1' },
        { email: 'load-207-0002@example.org', entityId: 'cand-2' }
      ]
    });
    expect(JSON.stringify(file)).not.toContain(PASSWORD);
  });

  it('starts at --offset, both in the candidate list and in the address numbering', async () => {
    const { client, state } = makeFake();
    const file = await runCreate(createOptions({ count: 2, offset: 3, prefix: 'load-207-lk-' }), client);
    expect(state.registered.map((user) => user.email)).toEqual([
      'load-207-lk-0003@example.org',
      'load-207-lk-0004@example.org'
    ]);
    expect(file.accounts.map((account) => account.entityId)).toEqual(['cand-3', 'cand-4']);
  });

  it('adds a sign-in link token per account with --link-tokens, and nothing else', async () => {
    const { client, state } = makeFake();
    const file = await runCreate(createOptions({ count: 2, linkTokens: true }), client);
    expect(state.links).toEqual(['load-207-0000@example.org', 'load-207-0001@example.org']);
    expect(file.accounts).toEqual([
      {
        email: 'load-207-0000@example.org',
        entityId: 'cand-0',
        tokenHash: 'hash-of-load-207-0000@example.org',
        linkType: 'magiclink'
      },
      {
        email: 'load-207-0001@example.org',
        entityId: 'cand-1',
        tokenHash: 'hash-of-load-207-0001@example.org',
        linkType: 'magiclink'
      }
    ]);
  });

  it('fails the run with the address when a registration fails, and starts no further account', async () => {
    const registerEditor = vi.fn(async (email: string) => {
      if (email === 'load-207-0000@example.org') throw new Error('registerEntityEditor: insert grant failed: boom');
      return `user-${email}`;
    });
    const { client } = makeFake({ registerEditor });
    await expect(runCreate(createOptions({ count: 1 }), client)).rejects.toThrow(
      /load-207-0000@example\.org: registerEntityEditor: insert grant failed: boom/
    );
    expect(registerEditor).toHaveBeenCalledTimes(1);
  });

  it('deletes the user whose sign-in link fails, and fails the run', async () => {
    const { client, state } = makeFake({
      generateSignInLink: vi.fn(async () => {
        throw new Error('link failed');
      })
    });
    await expect(runCreate(createOptions({ count: 1, linkTokens: true }), client)).rejects.toThrow(
      /link failed; the user was deleted again/
    );
    expect(state.deletedUsers).toEqual(['user-0']);
    expect(state.users).toEqual([]);
  });

  it('refuses a count above the candidates there are before creating anyone', async () => {
    const { client, state } = makeFake();
    await expect(runCreate(createOptions({ count: 6 }), client)).rejects.toThrow(/only 5 load_ candidates/);
    await expect(runCreate(createOptions({ count: 3, offset: 3 }), client)).rejects.toThrow(/only 5 load_ candidates/);
    expect(state.registered).toEqual([]);
  });

  it('refuses an empty password, a short prefix and the E2E mail domain', async () => {
    const { client, state } = makeFake();
    await expect(runCreate(createOptions({ password: '' }), client)).rejects.toThrow(/LOAD_CANDIDATE_PASSWORD/);
    await expect(runCreate(createOptions({ prefix: 'load-' }), client)).rejects.toThrow(/at least 8 characters/);
    await expect(runCreate(createOptions({ domain: 'openvaa.test' }), client)).rejects.toThrow(/openvaa\.test/);
    expect(state.registered).toEqual([]);
  });

  it('never runs more than four registrations at once', async () => {
    let running = 0;
    let peak = 0;
    const candidates = Array.from({ length: 12 }, (_, i) => ({ id: `cand-${i}`, external_id: `load_cand_${i}` }));
    const { client } = makeFake(
      {
        registerEditor: vi.fn(async (email: string) => {
          running += 1;
          peak = Math.max(peak, running);
          await new Promise((resolve) => setTimeout(resolve, 2));
          running -= 1;
          return `user-${email}`;
        })
      },
      { candidates }
    );
    await runCreate(createOptions({ count: 12 }), client);
    expect(peak).toBe(4);
  });
});

/** Seed for users that each edit one of the fake's `load_` candidates, `cand-<i>`. */
function editorsOf(users: Array<FakeUser>): Partial<FakeState> {
  return {
    users: [...users],
    candidates: users.map((_, i) => ({ id: `cand-${i}`, external_id: `load_cand_${i}` })),
    grants: users.map((user, i) => ({ userId: user.id, candidateId: `cand-${i}` }))
  };
}

describe('runTeardown (accounts)', () => {
  it("deletes each prefixed user who edits one of the project's load_ candidates, and no other", async () => {
    const users: Array<FakeUser> = Array.from({ length: 2500 }, (_, i) => ({
      id: `u-${i}`,
      email: i % 5 === 0 ? `LOAD-207-${String(i).padStart(4, '0')}@example.org` : `other-${i}@example.org`
    }));
    users.push({ id: 'no-email' });
    const { client, state } = makeFake({}, editorsOf(users));

    const result = await runTeardown({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client);

    expect(state.listUsersCalls).toBe(1);
    expect(state.editorReads).toEqual([LOAD_PROJECT]);
    const expected = users.filter((user) => user.email?.startsWith('LOAD-207-')).map((user) => user.id);
    expect(expected).toHaveLength(500);
    expect([...state.deletedUsers].sort()).toEqual([...expected].sort());
    expect(result).toEqual({ removed: 500 });
  });

  it('keeps a matching user who edits no load_ candidate of the project, such as an account of another run', async () => {
    const { client, state } = makeFake(
      {},
      {
        users: [
          { id: 'this-run', email: 'load-207-0000@example.org' },
          { id: 'other-run', email: 'load-207-0001@example.org' },
          { id: 'no-grant', email: 'load-207-0002@example.org' }
        ],
        candidates: [{ id: 'cand-0', external_id: 'load_cand_0' }],
        grants: [
          { userId: 'this-run', candidateId: 'cand-0' },
          { userId: 'other-run', candidateId: 'cand-of-another-project' }
        ]
      }
    );
    expect(await runTeardown({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client)).toEqual({
      removed: 1
    });
    expect(state.deletedUsers).toEqual(['this-run']);
  });

  it('keeps a user under the prefix at another domain, and one with more than digits after the prefix', async () => {
    const users: Array<FakeUser> = [
      { id: 'load', email: 'load-207-0001@example.org' },
      { id: 'load-wide-index', email: 'Load-207-12345@Example.org' },
      { id: 'other-domain', email: 'load-207-0002@example.com' },
      { id: 'sub-domain', email: 'load-207-0003@mail.example.org' },
      { id: 'domain-suffix', email: 'load-207-0004@example.org.evil' },
      { id: 'not-digits', email: 'load-207-kalle@example.org' },
      { id: 'short-index', email: 'load-207-001@example.org' },
      { id: 'dot-in-prefix', email: 'loadX207-0005@example.org' }
    ];
    const { client, state } = makeFake({}, editorsOf(users));

    expect(await runTeardown({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client)).toEqual({
      removed: 2
    });
    expect([...state.deletedUsers].sort()).toEqual(['load', 'load-wide-index']);
  });

  it('reads the prefix and the domain literally, not as patterns', async () => {
    const users: Array<FakeUser> = [
      { id: 'literal', email: 'load.207+0001@a.b' },
      { id: 'dot-matches-any', email: 'loadX207+0001@aXb' }
    ];
    const { client, state } = makeFake({}, editorsOf(users));
    expect(await runTeardown({ projectId: LOAD_PROJECT, prefix: 'load.207+', domain: 'a.b' }, client)).toEqual({
      removed: 1
    });
    expect(state.deletedUsers).toEqual(['literal']);
  });

  it('refuses a prefix shorter than 8 characters before listing anyone', async () => {
    const { client, state } = makeFake();
    await expect(
      runTeardown({ projectId: LOAD_PROJECT, prefix: 'load-20', domain: 'example.org' }, client)
    ).rejects.toThrow(/at least 8 characters/);
    expect(state.listUsersCalls).toBe(0);
  });

  it.each(['', '  ', 'load-207-0001@example.org'])("refuses the domain '%s' before listing anyone", async (domain) => {
    const { client, state } = makeFake();
    await expect(runTeardown({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain }, client)).rejects.toThrow(
      /address domain/
    );
    await expect(runVerifyClean({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain }, client)).rejects.toThrow(
      /address domain/
    );
    expect(state.listUsersCalls).toBe(0);
  });

  it('fails when the users cannot be listed, rather than reading it as no users', async () => {
    const { client } = makeFake({
      listUsers: vi.fn(async () => {
        throw new Error('listUsers failed');
      })
    });
    await expect(
      runTeardown({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client)
    ).rejects.toThrow(/listUsers failed/);
  });
});

describe('runEnsureProject and runDropProject', () => {
  it('ensures the load project through the client', async () => {
    const { client } = makeFake();
    await runEnsureProject({ projectId: LOAD_PROJECT }, client);
    expect(client.ensureProject).toHaveBeenCalledWith(LOAD_PROJECT);
  });

  it('deletes the project row of the id, which takes its settings and content rows with it', async () => {
    const { client } = makeFake();
    expect(await runDropProject({ projectId: LOAD_PROJECT }, client)).toEqual({ projects: 1 });
    expect(client.deleteProjectRow).toHaveBeenCalledWith(LOAD_PROJECT);
  });

  it.each([DEFAULT_PROJECT, E2E_PROJECT])('refuses to ensure or drop %s, always', async (projectId) => {
    const { client } = makeFake();
    await expect(runDropProject({ projectId }, client)).rejects.toThrow(/refuses/);
    await expect(runEnsureProject({ projectId }, client)).rejects.toThrow(/refuses/);
    expect(client.deleteProjectRow).not.toHaveBeenCalled();
    expect(client.ensureProject).not.toHaveBeenCalled();
  });
});

describe('runVerifyClean', () => {
  it('counts the matching users of every project, load_ candidates and the project row', async () => {
    const users = Array.from({ length: 1001 }, (_, i) => ({ id: `u-${i}`, email: `x-${i}@example.org` }));
    users.push({ id: 'left', email: 'load-207-0042@example.org' });
    users.push({ id: 'other-domain', email: 'load-207-0043@example.com' });
    const { client, state } = makeFake(
      { countLoadCandidates: vi.fn(async () => 3), projectExists: vi.fn(async () => true) },
      { users }
    );
    expect(
      await runVerifyClean({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client)
    ).toEqual({
      users: 1,
      candidates: 3,
      project: 1
    });
    expect(state.editorReads).toEqual([]);
    expect(client.countLoadCandidates).toHaveBeenCalledWith(LOAD_PROJECT);
  });

  it('reads zero everywhere for a clean run', async () => {
    const { client } = makeFake();
    expect(
      await runVerifyClean({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client)
    ).toEqual({
      users: 0,
      candidates: 0,
      project: 0
    });
  });

  it('does not check the project row of a served project', async () => {
    const { client } = makeFake({ projectExists: vi.fn(async () => true) });
    expect(
      await runVerifyClean(
        { projectId: DEFAULT_PROJECT, prefix: 'load-207-', domain: 'example.org', servedProject: true },
        client
      )
    ).toEqual({ users: 0, candidates: 0, project: undefined });
    expect(client.projectExists).not.toHaveBeenCalled();
  });
});
