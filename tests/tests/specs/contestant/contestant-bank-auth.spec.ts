/**
 * The identity-callback Edge Function, called directly (no browser, no live identity provider).
 *
 * Each test builds a synthetic JWE-encrypted Idura id_token (fixed test keys, kid test-enc-1/test-sig-1) with `buildTestIdToken`'s defaults: the issuer `MOCK_ISSUER` and the audience `MOCK_AUDIENCE` of the mock OIDC issuer (tests/tests/support/mockOidcIssuer.ts), so this spec and the browser specs are served by one `identity-callback` environment. It POSTs the token with a project and an entity type as the frontend server does, with the run's server secret in the credential header, and asserts the function's closed answer and what it wrote:
 * 1. A new identity gets an account, a confirmed candidate with the token's names, one editor grant and a registration of the candidate, and an `app_metadata` that holds the provider, the match property and the match value and neither a record of registrations, `hetu` nor `birthdate`. Those two are kept where only the database's own functions read them.
 * 2. The same identity is found again, and the two claims an older account still holds are removed.
 * 3. The same identity registers an organization beside the candidate: unconfirmed, nameless, its own grant and registration, which the account's own session reads back through `get_user_entities`.
 * 4. A sign-in of the same identity answers `signed_in` with a token that opens the account's own session, and writes no account, entity, grant or registration.
 * 5. A registration whose grant is gone answers `no_entity` and creates nothing.
 * 6. A type the project does not allow is refused before any account is created.
 * 7. A sign-in of an identity no account holds answers `no_account` and creates no account.
 * 8. A token the function cannot decrypt or verify, and a body without a token, get the one result each.
 * 9. A call without the server's secret, and a call with another secret, are refused before anything is read, and create no account.
 * 10. Five first sign-ins of one new identity sent at once make one account, one candidate and one editor grant.
 *
 * The spec owns two projects of its own, so the registration-mode matrices it needs never touch the settings row of the project the rest of the suite seeds: one allows the identity provider's mode for candidates and organizations, the other for neither. Both are removed, with every account and row the tests created, before and after the tests.
 *
 * Run: the project is part of every run. `tests/scripts/e2e-run.sh` serves `identity-callback` with the identity provider's test environment for the length of the run, and hands Playwright the same `IDENTITY_CALLBACK_SERVER_SECRET` it gives the function (see tests/IDURA-TEST-RUNBOOK.md → "Deterministic E2E run"); `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project bank-auth` runs this project alone. Against a stack whose `identity-callback` lacks that environment the tests fail on their own assertions.
 */

import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import * as jose from 'jose';
import { userEntities, verifyTokenHash } from '../../utils/authApi';
import { buildTestIdToken } from '../../utils/buildTestIdToken';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { getTestKeys } from '../../utils/testKeys';
import type { SupabaseClient, User } from '@supabase/supabase-js';

/**
 * The secret the frontend server sends to the function, which the E2E wrapper generates for each run and gives to the function and to Playwright alike. Read when a hook needs it, never at module load: a throw at module load fails `playwright test --list` and every project of the run, not only this one.
 *
 * @throws Error naming the variable when it is not set.
 */
function serverSecret(): string {
  const secret = process.env.IDENTITY_CALLBACK_SERVER_SECRET;
  if (!secret)
    throw new Error(
      'IDENTITY_CALLBACK_SERVER_SECRET is not set; the bank-auth tests call identity-callback as the frontend server does, with it.'
    );
  return secret;
}

/** The header that carries the server's secret. */
const SERVER_CREDENTIAL_HEADER = 'x-identity-callback-secret';

/** A value that is not the server's secret. */
const OTHER_SECRET = 'not-the-server-secret';

/** The account every project of `seed.sql` belongs to. */
const DEFAULT_ACCOUNT_ID = '00000000-0000-0000-0000-000000000001';

/** A project whose matrix allows the identity provider's mode for candidates and organizations. */
const OPEN_PROJECT_ID = '00000000-0000-0000-0000-00000000ba01';

/** A project whose matrix allows the identity provider's mode for no entity type. */
const CLOSED_PROJECT_ID = '00000000-0000-0000-0000-00000000ba02';

const PROJECT_SETTINGS: Record<string, Record<string, unknown>> = {
  [OPEN_PROJECT_ID]: {
    contestantApp: {
      servedEntityTypes: {
        candidate: { registrationModes: ['identity_provider'] },
        organization: { registrationModes: ['identity_provider'] }
      }
    }
  },
  [CLOSED_PROJECT_ID]: {
    contestantApp: {
      servedEntityTypes: { candidate: { registrationModes: ['email'] }, organization: { registrationModes: [] } }
    }
  }
};

/** The synthetic identity that registers. */
const TEST_IDENTITY = {
  sub: 'test-bank-auth-sub-001',
  given_name: 'Testi',
  family_name: 'Tunnistautuja',
  birthdate: '1990-01-15',
  hetu: '150190-999X',
  country: 'FI',
  identityscheme: 'fitupas'
};

/** A second synthetic identity, refused before an account is made for it. */
const REFUSED_IDENTITY = { ...TEST_IDENTITY, sub: 'test-bank-auth-sub-002' };

/** A third synthetic identity, presented without the server's secret, for which no account may come to exist. */
const UNCREDENTIALLED_IDENTITY = { ...TEST_IDENTITY, sub: 'test-bank-auth-sub-003' };

/** A fourth synthetic identity, whose first sign-ins all arrive at once, with names of its own so its candidates can be told from the first identity's. */
const CONCURRENT_IDENTITY = {
  ...TEST_IDENTITY,
  sub: 'test-bank-auth-sub-004',
  given_name: 'Samanaikainen',
  family_name: 'Kirjautuja'
};

/** A fifth synthetic identity, which signs in without having registered. */
const UNREGISTERED_IDENTITY = { ...TEST_IDENTITY, sub: 'test-bank-auth-sub-005' };

/** How many first sign-ins of the fourth identity are sent at once. */
const CONCURRENT_SIGN_INS = 5;

// Don't use stored auth — the function is called without a session.
test.use({ storageState: { cookies: [], origins: [] } });

/** An answer of the function. */
interface FunctionAnswer {
  status: number;
  body: Record<string, unknown>;
}

test.describe('candidate bank authentication', { tag: ['@bank-auth'] }, () => {
  test.describe.configure({ mode: 'serial' });

  let adminClient: SupabaseClient;
  let publishableKey: string;
  let secret: string;
  let testKeys: Awaited<ReturnType<typeof getTestKeys>>;
  let userId: string;
  let candidateId: string;
  let organizationId: string;

  /**
   * POST a body to the function as the frontend server does: the publishable key, and the server's secret in the credential header.
   *
   * @param credential - The value of the credential header, or null to send none.
   */
  async function callFunction(
    body: Record<string, unknown>,
    credential: string | null = secret
  ): Promise<FunctionAnswer> {
    const response = await fetch(`${supabaseUrl()}/functions/v1/identity-callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${publishableKey}`,
        apikey: publishableKey,
        ...(credential === null ? {} : { [SERVER_CREDENTIAL_HEADER]: credential })
      },
      body: JSON.stringify(body)
    });
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  }

  /** POST a fresh token of an identity for a project and an entity type. */
  async function register(
    identity: typeof TEST_IDENTITY,
    projectId: string,
    entityType: string
  ): Promise<FunctionAnswer> {
    const idToken = await buildTestIdToken(identity, testKeys.sigPriv, testKeys.encPubJwk);
    return callFunction({ id_token: idToken, project_id: projectId, entity_type: entityType });
  }

  /** POST a fresh token of an identity to sign in to a project, with no entity type. */
  async function signIn(identity: typeof TEST_IDENTITY, projectId: string): Promise<FunctionAnswer> {
    const idToken = await buildTestIdToken(identity, testKeys.sigPriv, testKeys.encPubJwk);
    return callFunction({ id_token: idToken, project_id: projectId, intent: 'sign_in' });
  }

  /** The ids of every account whose `app_metadata` holds the match value. Other projects of a run make accounts of their own meanwhile, so the accounts are counted by identity, never all of them. */
  async function accountIdsOf(sub: string): Promise<Array<string>> {
    const ids = new Array<string>();
    for (let page = 1; ; page++) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error(`listUsers failed: ${error.message}`);
      ids.push(...data.users.filter((user) => user.app_metadata?.identity_match_value === sub).map((user) => user.id));
      if (data.users.length < 1000) return ids;
    }
  }

  /** The entities the database records the account as having registered, which the test-only `test_identity_registrations` lists for the service role. */
  async function registrationsOf(id: string): Promise<Array<Record<string, unknown>>> {
    const { data, error } = await adminClient.rpc('test_identity_registrations', { p_user_ids: [id] });
    if (error) throw new Error(`test_identity_registrations failed: ${error.message}`);
    return ((data ?? []) as Array<Record<string, unknown>>).sort((a, b) =>
      String(a.entity_type).localeCompare(String(b.entity_type))
    );
  }

  /** The account whose `app_metadata` holds the match value, or undefined. */
  async function accountOf(sub: string): Promise<User | undefined> {
    for (let page = 1; ; page++) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error(`listUsers failed: ${error.message}`);
      const found = data.users.find((user) => user.app_metadata?.identity_match_value === sub);
      if (found) return found;
      if (data.users.length < 1000) return undefined;
    }
  }

  /** The account's `app_metadata`, read again. */
  async function metadataOf(id: string): Promise<Record<string, unknown>> {
    const { data, error } = await adminClient.auth.admin.getUserById(id);
    if (error) throw new Error(`getUserById failed: ${error.message}`);
    return data.user.app_metadata ?? {};
  }

  /**
   * The organization the account registered in a project, as the account's own session reads it from `get_user_entities`: the registrations are rows no API role can read, the service role included, so they are read through the session the function's sign-in token opens. The token is spent by the read.
   *
   * @param token - The sign-in token of a successful answer.
   * @param projectId - The project.
   * @returns The id, or undefined when the answer names none.
   */
  async function registeredOrganizationOf(token: unknown, projectId: string): Promise<unknown> {
    const session = await verifyTokenHash({ tokenHash: String(token), type: 'magiclink' });
    const answer = await userEntities({ accessToken: session.accessToken, projectId });
    expect(answer.status).toBe(200);
    return (answer.body as Record<string, unknown> | null)?.organization;
  }

  /** The grants the account holds, without their ids. */
  async function grantsOf(id: string): Promise<Array<Record<string, unknown>>> {
    const { data, error } = await adminClient
      .from('grants')
      .select('scope, target_type, target_id, role')
      .eq('user_id', id)
      .order('target_type');
    if (error) throw new Error(`grants read failed: ${error.message}`);
    return data ?? [];
  }

  /** The rows of an entity table in a project. */
  async function rowsIn(table: 'candidates' | 'organizations', projectId: string, columns: string) {
    const { data, error } = await adminClient.from(table).select(columns).eq('project_id', projectId);
    if (error) throw new Error(`${table} read failed: ${error.message}`);
    return (data ?? []) as unknown as Array<Record<string, unknown>>;
  }

  /** Remove both identities' accounts and grants, and both projects with every row in them. */
  async function removeEverything(): Promise<void> {
    for (const identity of [
      TEST_IDENTITY,
      REFUSED_IDENTITY,
      UNCREDENTIALLED_IDENTITY,
      CONCURRENT_IDENTITY,
      UNREGISTERED_IDENTITY
    ]) {
      const account = await accountOf(identity.sub);
      if (!account) continue;
      const { error: grantError } = await adminClient.from('grants').delete().eq('user_id', account.id);
      if (grantError) throw new Error(`grants delete failed: ${grantError.message}`);
      const { error: userError } = await adminClient.auth.admin.deleteUser(account.id);
      if (userError) throw new Error(`deleteUser failed: ${userError.message}`);
    }
    await new SupabaseAdminClient().removeProjects([OPEN_PROJECT_ID, CLOSED_PROJECT_ID]);
  }

  test.beforeAll(async () => {
    // Built through dev-seed's guarded factory, which refuses a non-local SUPABASE_URL before any service-role request is sent.
    adminClient = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
    publishableKey = supabasePublishableKey();
    secret = serverSecret();
    testKeys = await getTestKeys();

    await removeEverything();
    for (const [id, settings] of Object.entries(PROJECT_SETTINGS)) {
      const { error: projectError } = await adminClient
        .from('projects')
        .insert({ id, account_id: DEFAULT_ACCOUNT_ID, name: `Project ${id}`, default_locale: 'en' });
      if (projectError) throw new Error(`projects insert failed: ${projectError.message}`);
      const { error: settingsError } = await adminClient.from('app_settings').insert({ project_id: id, settings });
      if (settingsError) throw new Error(`app_settings insert failed: ${settingsError.message}`);
    }
  });

  test.afterAll(async () => {
    if (adminClient) await removeEverything();
  });

  test('creates an account, a confirmed candidate, its grant and its record for a new identity', async () => {
    const answer = await register(TEST_IDENTITY, OPEN_PROJECT_ID, 'candidate');

    expect(answer.status).toBe(200);
    expect(answer.body.result).toBe('created');
    expect(typeof answer.body.token).toBe('string');
    expect(answer.body.token).not.toBe('');
    expect(Object.keys(answer.body).sort()).toEqual(['result', 'token']);

    const account = await accountOf(TEST_IDENTITY.sub);
    expect(account).toBeDefined();
    userId = account!.id;

    const candidates = await rowsIn('candidates', OPEN_PROJECT_ID, 'id, first_name, last_name, confirmed');
    expect(candidates).toHaveLength(1);
    candidateId = candidates[0].id as string;
    expect(candidates[0]).toMatchObject({
      first_name: TEST_IDENTITY.given_name,
      last_name: TEST_IDENTITY.family_name,
      confirmed: true
    });

    expect(await grantsOf(userId)).toEqual([
      { scope: 'entity', target_type: 'candidate', target_id: candidateId, role: 'editor' }
    ]);

    const metadata = await metadataOf(userId);
    expect(metadata.identity_provider).toBe('idura-ftn');
    expect(metadata.identity_match_prop).toBe('sub');
    expect(metadata.identity_match_value).toBe(TEST_IDENTITY.sub);
    expect(metadata.registered_entities).toBeUndefined();
    expect(metadata.hetu).toBeUndefined();
    expect(metadata.birthdate).toBeUndefined();
    const { data: revealed, error: revealError } = await adminClient.rpc('admin_identifier_reveal', {
      p_project_id: OPEN_PROJECT_ID,
      p_entity_type: 'candidate',
      p_entity_id: candidateId,
      p_user_id: userId,
      p_actor: userId
    });
    expect(revealError).toBeNull();
    expect(revealed).toMatchObject({ personal_identifiers: { birth_date: TEST_IDENTITY.birthdate } });
    expect(JSON.stringify(revealed), 'the identity code is kept nowhere').not.toContain(TEST_IDENTITY.hetu);
    expect(await registeredOrganizationOf(answer.body.token, OPEN_PROJECT_ID)).toBeUndefined();
  });

  test('refuses a token encrypted for a key the function does not hold, with the invalid-token result alone', async () => {
    const { publicKey: wrongEncPub } = await jose.generateKeyPair('RSA-OAEP-256', { extractable: true });
    const wrongEncJwk = await jose.exportJWK(wrongEncPub);
    wrongEncJwk.kid = 'wrong-enc-1';
    wrongEncJwk.alg = 'RSA-OAEP-256';
    wrongEncJwk.use = 'enc';

    const mismatchedToken = await buildTestIdToken(TEST_IDENTITY, testKeys.sigPriv, wrongEncJwk);
    const answer = await callFunction({
      id_token: mismatchedToken,
      project_id: OPEN_PROJECT_ID,
      entity_type: 'candidate'
    });

    expect(answer.status).toBe(401);
    expect(answer.body).toEqual({ result: 'invalid_token' });
  });

  test('finds the same candidate for a returning identity and removes the claims an older account holds', async () => {
    expect(userId, 'the first test created the account').toBeTruthy();
    const { error: plantError } = await adminClient.auth.admin.updateUserById(userId, {
      app_metadata: { hetu: TEST_IDENTITY.hetu, birthdate: TEST_IDENTITY.birthdate }
    });
    expect(plantError).toBeNull();
    const planted = await metadataOf(userId);
    expect(planted.hetu).toBeDefined();
    expect(planted.birthdate).toBeDefined();

    const answer = await register(TEST_IDENTITY, OPEN_PROJECT_ID, 'candidate');

    expect(answer.status).toBe(200);
    expect(answer.body.result).toBe('found');
    expect(typeof answer.body.token).toBe('string');
    expect(Object.keys(answer.body).sort()).toEqual(['result', 'token']);

    expect(await rowsIn('candidates', OPEN_PROJECT_ID, 'id')).toEqual([{ id: candidateId }]);
    expect(await grantsOf(userId)).toEqual([
      { scope: 'entity', target_type: 'candidate', target_id: candidateId, role: 'editor' }
    ]);

    const metadata = await metadataOf(userId);
    expect(metadata.registered_entities).toBeUndefined();
    expect(metadata.hetu).toBeUndefined();
    expect(metadata.birthdate).toBeUndefined();
  });

  test('creates an unconfirmed, nameless organization for the same identity beside its candidate', async () => {
    expect(candidateId, 'the first test created the candidate').toBeTruthy();
    const answer = await register(TEST_IDENTITY, OPEN_PROJECT_ID, 'organization');

    expect(answer.status).toBe(200);
    expect(answer.body.result).toBe('created');
    expect(typeof answer.body.token).toBe('string');

    const organizations = await rowsIn('organizations', OPEN_PROJECT_ID, 'id, name, confirmed');
    expect(organizations).toHaveLength(1);
    organizationId = organizations[0].id as string;
    expect(organizations[0]).toMatchObject({ name: null, confirmed: false });

    expect(await grantsOf(userId)).toEqual([
      { scope: 'entity', target_type: 'candidate', target_id: candidateId, role: 'editor' },
      { scope: 'entity', target_type: 'organization', target_id: organizationId, role: 'editor' }
    ]);

    expect((await metadataOf(userId)).registered_entities).toBeUndefined();
    expect(await registeredOrganizationOf(answer.body.token, OPEN_PROJECT_ID)).toBe(organizationId);
  });

  test("signs in the same identity's account with a sign-in and writes no account, entity, grant or registration", async () => {
    expect(organizationId, 'the organization test ran').toBeTruthy();
    const before = {
      accounts: await accountIdsOf(TEST_IDENTITY.sub),
      candidates: await rowsIn('candidates', OPEN_PROJECT_ID, 'id'),
      organizations: await rowsIn('organizations', OPEN_PROJECT_ID, 'id'),
      grants: await grantsOf(userId),
      registrations: await registrationsOf(userId)
    };
    expect(before.accounts).toEqual([userId]);
    expect(before.registrations).toEqual([
      { entity_type: 'candidate', entity_id: candidateId },
      { entity_type: 'organization', entity_id: organizationId }
    ]);

    const answer = await signIn(TEST_IDENTITY, OPEN_PROJECT_ID);

    expect(answer.status).toBe(200);
    expect(answer.body.result).toBe('signed_in');
    expect(typeof answer.body.token).toBe('string');
    expect(answer.body.token).not.toBe('');
    expect(Object.keys(answer.body).sort()).toEqual(['result', 'token']);

    const session = await verifyTokenHash({ tokenHash: String(answer.body.token), type: 'magiclink' });
    expect(jose.decodeJwt(session.accessToken).sub, 'the user the token signs in').toBe(userId);

    expect({
      accounts: await accountIdsOf(TEST_IDENTITY.sub),
      candidates: await rowsIn('candidates', OPEN_PROJECT_ID, 'id'),
      organizations: await rowsIn('organizations', OPEN_PROJECT_ID, 'id'),
      grants: await grantsOf(userId),
      registrations: await registrationsOf(userId)
    }).toEqual(before);
  });

  test('answers no_entity and creates nothing when the grant on the recorded candidate is gone', async () => {
    expect(organizationId, 'the organization test ran').toBeTruthy();
    const { error: revokeError } = await adminClient
      .from('grants')
      .delete()
      .eq('user_id', userId)
      .eq('target_id', candidateId);
    expect(revokeError).toBeNull();

    const answer = await register(TEST_IDENTITY, OPEN_PROJECT_ID, 'candidate');

    expect(answer.status).toBe(200);
    expect(answer.body.result).toBe('no_entity');
    expect(typeof answer.body.token).toBe('string');

    expect(await rowsIn('candidates', OPEN_PROJECT_ID, 'id')).toEqual([{ id: candidateId }]);
    expect(await grantsOf(userId)).toEqual([
      { scope: 'entity', target_type: 'organization', target_id: organizationId, role: 'editor' }
    ]);
  });

  test('refuses a type the project does not allow and creates no account for the identity', async () => {
    const answer = await register(REFUSED_IDENTITY, CLOSED_PROJECT_ID, 'candidate');

    expect(answer.status).toBe(403);
    expect(answer.body).toEqual({ result: 'mode_not_allowed' });
    expect(await accountOf(REFUSED_IDENTITY.sub)).toBeUndefined();
    expect(await rowsIn('candidates', CLOSED_PROJECT_ID, 'id')).toEqual([]);
  });

  test('answers a sign-in of an identity no account holds with the no-account result alone and creates no account', async () => {
    const answer = await signIn(UNREGISTERED_IDENTITY, OPEN_PROJECT_ID);

    expect(answer.status).toBe(404);
    expect(answer.body).toEqual({ result: 'no_account' });
    expect(await accountIdsOf(UNREGISTERED_IDENTITY.sub)).toEqual([]);
  });

  test('should handle CORS preflight correctly', async () => {
    const response = await fetch(`${supabaseUrl()}/functions/v1/identity-callback`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5174',
        'Access-Control-Request-Method': 'POST'
      }
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('access-control-allow-methods')).toContain('POST');
  });

  test('answers a body without a token with the bad-request result alone', async () => {
    const answer = await callFunction({});

    expect(answer.status).toBe(400);
    expect(answer.body).toEqual({ result: 'bad_request' });
  });

  test('answers a token that is not a JWE or a JWT with the invalid-token result alone', async () => {
    const answer = await callFunction({ id_token: 'not.a.valid.jwt.token', project_id: OPEN_PROJECT_ID });

    expect(answer.status).toBe(401);
    expect(answer.body).toEqual({ result: 'invalid_token' });
  });

  test("refuses a call without the server's secret and creates no account for a valid token", async () => {
    const idToken = await buildTestIdToken(UNCREDENTIALLED_IDENTITY, testKeys.sigPriv, testKeys.encPubJwk);
    const answer = await callFunction(
      { id_token: idToken, project_id: OPEN_PROJECT_ID, entity_type: 'candidate' },
      null
    );

    expect(answer.status).toBe(401);
    expect(answer.body).toEqual({ result: 'refused' });
    expect(await accountOf(UNCREDENTIALLED_IDENTITY.sub)).toBeUndefined();
  });

  test('refuses a call with another secret and creates no account for a valid token', async () => {
    const idToken = await buildTestIdToken(UNCREDENTIALLED_IDENTITY, testKeys.sigPriv, testKeys.encPubJwk);
    const answer = await callFunction(
      { id_token: idToken, project_id: OPEN_PROJECT_ID, entity_type: 'candidate' },
      OTHER_SECRET
    );

    expect(answer.status).toBe(401);
    expect(answer.body).toEqual({ result: 'refused' });
    expect(await accountOf(UNCREDENTIALLED_IDENTITY.sub)).toBeUndefined();
  });

  test('five concurrent first sign-ins of one identity create one candidate and one editor grant', async () => {
    const answers = await Promise.all(
      Array.from({ length: CONCURRENT_SIGN_INS }, () => register(CONCURRENT_IDENTITY, OPEN_PROJECT_ID, 'candidate'))
    );

    const account = await accountOf(CONCURRENT_IDENTITY.sub);
    expect(account, 'the sign-ins made an account').toBeDefined();
    const created = (await rowsIn('candidates', OPEN_PROJECT_ID, 'id, first_name, last_name')).filter(
      (row) => row.first_name === CONCURRENT_IDENTITY.given_name && row.last_name === CONCURRENT_IDENTITY.family_name
    );
    expect(created, 'candidates made for the identity').toHaveLength(1);
    expect((await grantsOf(account!.id)).filter((grant) => grant.target_type === 'candidate')).toEqual([
      { scope: 'entity', target_type: 'candidate', target_id: created[0].id, role: 'editor' }
    ]);

    expect(answers.map((answer) => answer.status)).toEqual(Array(CONCURRENT_SIGN_INS).fill(200));
    for (const answer of answers) {
      expect(['created', 'found']).toContain(answer.body.result);
      expect(typeof answer.body.token).toBe('string');
    }
    expect(answers.filter((answer) => answer.body.result === 'created')).toHaveLength(1);
  });
});
