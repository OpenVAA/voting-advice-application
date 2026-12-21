import { createHmac, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import {
  BUILT_IN_OVERRIDES,
  BUILT_IN_TEMPLATES,
  createServiceRoleClient,
  fanOutLocales,
  runPipeline,
  Writer
} from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createContestantIdentityProviderErrorPage } from '../../fixtures/contestant/contestantIdentityProviderError.fixture';
import { createContestantIdentityProviderGate } from '../../fixtures/contestant/contestantIdentityProviderGate.fixture';
import { createContestantTermsOfUsePage } from '../../fixtures/contestant/contestantTermsOfUsePage.fixture';
import {
  createIdentityProviderFlow,
  removeIdentityProviderUsersAndEntities
} from '../../fixtures/shared/identityProviderFlow.fixture';
import { IDENTITY_PROVIDER_ROUND_TRIP_TIMEOUT } from '../../helpers/timeouts';
import { runTeardownAsserted } from '../../setup/shared/assertTeardown';
import { setupFromTemplate } from '../../setup/shared/setupFromTemplate';
import { encodeMockScenario, IDURA_CLAIMS, MOCK_ISSUER, MOCK_SCENARIO_COOKIE } from '../../support/mockOidcIssuer';
import { extractServedProjectId } from '../../support/servedProject';
import { routeUntilEnded } from '../../utils/endableRoute';
import { centralOriginFromEnv, runOriginFromEnv } from '../../utils/runOrigin';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { Browser, BrowserContext, Page } from '@playwright/test';

/**
 * # Bank ID through the central host, with the frontend in host mode
 *
 * A throwaway, tightly scoped test outside the canonical suite: it runs only in the opt-in project `scratch-central-bank-id`, under `PLAYWRIGHT_FRONTEND_HOST_MODE`, with the wrapper serving the frontend in host mode on `*.localhost:5173`: the suite project on its tenant host `e2e.localhost`, the central host `admin.localhost`. To be integrated into the canonical suite at milestone close (see phase 274).
 *
 * The first test fails by name when the frontend is not served in host mode: the tenant host must serve the suite project, the central host must refuse a voter page and serve the Admin App's login, bare `localhost` must serve nothing, and the identity provider's flow cookie, which is `Secure`, must be kept by the browser on the plain-http tenant host.
 *
 * The other tests walk the identity provider's flow, served by the mock issuer, which accepts only the central host's callback as a redirect in this run:
 *
 * 1. A registration on the tenant host passes through the central host's callback and lands signed in on the tenant's Contestant App home. The session cookie is the tenant host's and not the central host's, and every flow cookie is host-only on the tenant host.
 * 2. An identity registers, and in a fresh browser signs in with the provider, landing signed in on its home on the tenant host.
 * 3. A third project, given a subdomain host under `localhost` by the test after the mock's registered list was fixed, registers an identity on its own host, signed in there, and the identity's candidate is that project's.
 * 4. A validly signed state naming a host no project holds is refused by the central host with a bare 400 and no `Location`. The same signing names the suite's tenant host and is relayed, so the refusal is the host's.
 * 5. A state the flow issued, with one character of its payload changed, is refused by the central host with a bare 400.
 * 6. A code and state the provider returned to one browser, opened in another, pass the central host and end on the tenant's error screen with `invalid_state`, and no account exists for the identity.
 *
 * The tests run in file order in one worker, and each is independent of the others' outcome: each mints its own identity in browsers of its own.
 *
 * ## What it writes
 *
 * What the `data-setup-identity-provider` project seeds in the canonical suite, which this project does not depend on: the `perm-identity-provider` dataset under the `e2e-bankauth-idp-` prefix, with the candidates' registration modes stated in full, which replaces the stored settings row whole. `beforeAll` first removes the users and entities an earlier run left; `afterAll` removes the dataset, asserting the rows are gone, and those users and entities again. Both are idempotent, so a worker restarted after a failed test seeds again safely. In a scoped run nothing else writes the settings row.
 *
 * The flows make accounts and candidates under the minted identities' prefix, which the same removal reaches. The third project's test makes a project of a fixed id under the default account, with the same dataset, a copy of the suite project's settings row and a subdomain host, and removes it with every row in it at its end; `beforeAll` and `afterAll` remove it too, whatever run left it, and the wrapper's teardown removes every subdomain host under `localhost`.
 */

const DATASET_TEMPLATE = 'perm-identity-provider';

const DATASET_PREFIX = 'e2e-bankauth-idp-';

/** The flow cookie the authorize step sets; its value is the signed state. */
const STATE_COOKIE = 'oidc_state';

/** The prefix of every flow cookie the authorize step sets. */
const FLOW_COOKIE_PREFIX = 'oidc_';

/** The session cookies `@supabase/ssr` writes: `sb-<first label of the project host>-auth-token` and its chunks. */
const SESSION_COOKIE = /^sb-[A-Za-z0-9-]+-auth-token(?:\.\d+)?$/;

/** The central host's callback, the one redirect the mock accepts in this run. */
const CENTRAL_CALLBACK_PATH = '/api/oidc/central-callback';

/** The tenant's own callback, where the code is exchanged. */
const TENANT_CALLBACK_PATH = '/api/oidc/callback';

/** The third project: a fixed id under the default account, so a run that stopped half way leaves nothing the next run cannot find. */
const THIRD_PROJECT_ID = '00000000-0000-0000-0000-000000272c07';

/** The label of the third project's subdomain host under the run's `tenant_zone`. */
const THIRD_PROJECT_LABEL = 'e2e-272-third';

/** The path of the mock issuer's authorization endpoint, which answers with a redirect to the registered callback. */
const MOCK_AUTHORIZE_PATH = '/oauth2/authorize';

/** The host where the mock issuer reads its scenario cookie. */
const MOCK_ISSUER_HOST = '127.0.0.1';

const identityProviderFlow = createIdentityProviderFlow();

/** A service-role client, for the rows no project-scoped helper reaches. */
function serviceClient() {
  return createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
}

/** Remove the third project with every row in it; a no-op when it does not exist. */
async function removeThirdProject(): Promise<void> {
  const { error } = await serviceClient().from('projects').delete().eq('id', THIRD_PROJECT_ID);
  if (error) throw new Error(`removeThirdProject: ${error.message}`);
}

/**
 * Create the third project: the dataset the suite project holds, which the Contestant App needs an election of, a copy of the suite project's settings row, which lets candidates register with the provider, and a verified subdomain host under the run's `tenant_zone`.
 *
 * @param thirdClient - The admin client of the third project.
 * @returns The host the database wrote.
 */
async function createThirdProject(thirdClient: SupabaseAdminClient): Promise<string> {
  const service = serviceClient();
  await thirdClient.ensureProject();
  const template = BUILT_IN_TEMPLATES[DATASET_TEMPLATE];
  if (!template) throw new Error(`createThirdProject: no template ${DATASET_TEMPLATE}`);
  const rows = runPipeline({ ...template, projectId: THIRD_PROJECT_ID }, BUILT_IN_OVERRIDES[DATASET_TEMPLATE] ?? {});
  fanOutLocales(rows, template, template.seed ?? 42);
  await new Writer({ projectId: THIRD_PROJECT_ID }).write(rows, DATASET_PREFIX, {
    openForVoters: template.openForVoters,
    portraits: template.portraits,
    templateName: DATASET_TEMPLATE
  });
  const { data: suiteSettings, error: readError } = await service
    .from('app_settings')
    .select('settings')
    .eq('project_id', resolveE2eProjectId())
    .single();
  if (readError)
    throw new Error(`createThirdProject: reading the suite project's settings failed: ${readError.message}`);
  const { error: writeError } = await service
    .from('app_settings')
    .update({ settings: suiteSettings.settings })
    .eq('project_id', THIRD_PROJECT_ID);
  if (writeError) throw new Error(`createThirdProject: writing the settings failed: ${writeError.message}`);
  const { data: host, error: hostError } = await service.rpc('test_project_subdomain_set', {
    p_project_id: THIRD_PROJECT_ID,
    p_label: THIRD_PROJECT_LABEL
  });
  if (hostError) throw new Error(`createThirdProject: test_project_subdomain_set failed: ${hostError.message}`);
  return String(host);
}

/**
 * A compact JWS with one character of its payload changed, the header and the signature left as they were.
 *
 * @param state - The compact JWS.
 */
function changePayload(state: string): string {
  const [header, payload, signature] = state.split('.');
  if (!payload || payload.length < 2) throw new Error('changePayload: the state has no payload');
  const at = Math.floor(payload.length / 2);
  return `${header}.${payload.slice(0, at)}${payload[at] === 'A' ? 'B' : 'A'}${payload.slice(at + 1)}.${signature}`;
}

/**
 * The server secret of the run, which the wrapper hands Playwright and the frontend alike.
 *
 * @throws Error naming the variable when it is not set.
 */
function serverSecret(): string {
  const secret = process.env.IDENTITY_CALLBACK_SERVER_SECRET;
  if (!secret)
    throw new Error('IDENTITY_CALLBACK_SERVER_SECRET is not set: run this spec through tests/scripts/e2e-run.sh');
  return secret;
}

/**
 * A state signed as the authorize step signs one: a compact JWS with the header `{"alg":"HS256"}` and the payload `{ v, o, p, f, iat, exp }`, under the HKDF-SHA256 subkey of the server secret (salt `openvaa`, info `oidc-state/v1`).
 *
 * @param origin - The tenant origin the state names.
 * @param projectId - The project the state names.
 * @returns The compact JWS.
 */
function signState(origin: string, projectId: string): string {
  const key = Buffer.from(hkdfSync('sha256', serverSecret(), 'openvaa', 'oidc-state/v1', 32));
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const signingInput = `${encode({ alg: 'HS256' })}.${encode({
    v: 1,
    o: origin,
    p: projectId,
    f: randomBytes(16).toString('base64url'),
    iat: now,
    exp: now + 600
  })}`;
  return `${signingInput}.${createHmac('sha256', key).update(signingInput).digest('base64url')}`;
}

/**
 * The central callback's address for a code and a state.
 *
 * @param code - The code.
 * @param state - The state.
 */
function centralCallbackUrl(code: string, state: string): string {
  const url = new URL(CENTRAL_CALLBACK_PATH, centralOriginFromEnv());
  url.searchParams.set('code', code);
  url.searchParams.set('state', state);
  return url.href;
}

/**
 * Record the origin and path of every navigation request of a page's main frame, redirects included. The query, which carries the code and the state, is left out.
 *
 * @param page - The page.
 * @returns The list, filled as the page navigates.
 */
function recordNavigations(page: Page): Array<string> {
  const visited: Array<string> = [];
  page.on('request', (request) => {
    if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) return;
    const url = new URL(request.url());
    visited.push(`${url.origin}${url.pathname}`);
  });
  return visited;
}

/**
 * Assert that a flow returned through the central host's callback and then the tenant's own.
 *
 * @param visited - The navigations {@link recordNavigations} recorded.
 * @param tenant - The tenant origin.
 */
function expectReturnedThroughCentral(visited: ReadonlyArray<string>, tenant: string): void {
  expect(visited, 'the provider returned the browser to the central host’s callback').toContain(
    `${centralOriginFromEnv()}${CENTRAL_CALLBACK_PATH}`
  );
  expect(visited, 'the central host sent the browser on to the tenant’s callback').toContain(
    `${tenant}${TENANT_CALLBACK_PATH}`
  );
}

/**
 * Assert that a browser holds a session on a tenant host and none on the central host.
 *
 * @param context - The browser context.
 * @param tenant - The tenant origin.
 */
async function expectSessionOnTenantOnly(context: BrowserContext, tenant: string): Promise<void> {
  expect(await sessionCookieCount(context, tenant), 'session cookies on the tenant host').toBeGreaterThan(0);
  expect(await sessionCookieCount(context, centralOriginFromEnv()), 'session cookies on the central host').toBe(0);
}

/**
 * How many session cookies a browser sends to an origin.
 *
 * @param context - The browser context.
 * @param origin - The origin.
 */
async function sessionCookieCount(context: BrowserContext, origin: string): Promise<number> {
  return (await context.cookies(origin)).filter((cookie) => SESSION_COOKIE.test(cookie.name)).length;
}

/**
 * A fresh browser context whose relative addresses are a tenant's.
 *
 * @param browser - The browser.
 * @param origin - The tenant origin.
 */
async function tenantContext(browser: Browser, origin: string): Promise<BrowserContext> {
  return browser.newContext({ baseURL: origin, ignoreHTTPSErrors: true });
}

/**
 * Choose the provider's answer for an identity already minted, in another browser context: the mock's scenario cookie, as `mintIdentity` writes it, for that `sub`.
 *
 * @param context - The browser context.
 * @param sub - The minted `sub`.
 */
async function selectIdentity(context: BrowserContext, sub: string): Promise<void> {
  await context.addCookies([
    {
      name: MOCK_SCENARIO_COOKIE,
      value: encodeMockScenario({
        sub,
        givenName: IDURA_CLAIMS.given_name,
        familyName: IDURA_CLAIMS.family_name,
        outcome: 'success'
      }),
      domain: MOCK_ISSUER_HOST,
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'Lax'
    }
  ]);
}

/**
 * Start the provider's flow from the tenant page a page is on, and capture the address the provider returns the browser to, without opening it. The browser's request to the provider is sent to the provider without following its redirect, and the browser is given an empty page in its place, so no callback is reached and the code is not spent. The redirect is read there because a route does not see the requests a redirect makes. The step returns once that page has loaded, so no navigation of the page is pending; an aborted one would commit an error page later and interrupt the next.
 *
 * @param page - A page on a tenant host, in a context an identity was minted for.
 * @param body - The authorize step's body: a registration's type or a sign-in's intent.
 * @returns The central callback's address, with the code and the state the provider returned.
 */
async function captureProviderReturn(page: Page, body: Record<string, string>): Promise<string> {
  const isProviderAuthorize = (url: URL) => url.origin === MOCK_ISSUER && url.pathname === MOCK_AUTHORIZE_PATH;
  const authorize = await page.evaluate(async (requestBody) => {
    const response = await fetch('/api/oidc/authorize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    return {
      status: response.status,
      authorizeUrl: ((await response.json()) as { authorizeUrl?: string }).authorizeUrl
    };
  }, body);
  expect(authorize.status, 'the tenant host started the identity provider flow').toBe(200);

  const answer: { status?: number; location?: string } = {};
  const endRoute = await routeUntilEnded(page, isProviderAuthorize, async (route) => {
    endRoute();
    const response = await route.fetch({ maxRedirects: 0 });
    answer.location = response.headers()['location'];
    answer.status = response.status();
    await route.fulfill({ status: 200, contentType: 'text/html', body: '' });
  });
  await page.evaluate((href) => window.location.assign(href), authorize.authorizeUrl ?? '');
  await expect
    .poll(() => answer.status, {
      message: 'the provider answered the authorization request',
      timeout: IDENTITY_PROVIDER_ROUND_TRIP_TIMEOUT
    })
    .toBeDefined();
  expect(answer.status, 'the provider’s answer to the authorization request').toBe(302);
  await page.waitForURL(isProviderAuthorize);
  const returned = new URL(answer.location ?? '', MOCK_ISSUER);
  expect(`${returned.origin}${returned.pathname}`, 'where the provider returns the browser').toBe(
    `${centralOriginFromEnv()}${CENTRAL_CALLBACK_PATH}`
  );
  return returned.href;
}

test.beforeAll(async () => {
  await removeThirdProject();
  await setupFromTemplate(DATASET_TEMPLATE, {
    appSettingsOverride: {
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['identity_provider', 'email', 'code'] } } }
    }
  });
  await removeIdentityProviderUsersAndEntities(new SupabaseAdminClient());
});

test.afterAll(async () => {
  await removeThirdProject();
  const client = new SupabaseAdminClient();
  await runTeardownAsserted(DATASET_PREFIX, client);
  await removeIdentityProviderUsersAndEntities(client);
});

test('central bank-id: host mode is served', async ({ page, context }) => {
  const tenant = runOriginFromEnv();
  const central = centralOriginFromEnv();
  const bare = `http://localhost:${new URL(tenant).port}`;

  expect(
    new URL(tenant).hostname,
    'the runner names no tenant host: E2E_FRONTEND_HOST_MODE is unset, so the wrapper did not run with PLAYWRIGHT_FRONTEND_HOST_MODE'
  ).toBe('e2e.localhost');
  expect(new URL(central).hostname, 'the runner names no central host').toBe('admin.localhost');

  const tenantRoot = await page.goto(`${tenant}/`);
  expect(tenantRoot?.status(), 'the tenant host e2e.localhost is not served: it is not mapped to a project').toBe(200);
  expect(
    extractServedProjectId((await tenantRoot?.text()) ?? ''),
    'the tenant host e2e.localhost serves another project than the suite seeds'
  ).toBe(resolveE2eProjectId());

  const centralRoot = await page.goto(`${central}/`);
  expect(
    centralRoot?.status(),
    'the central host admin.localhost serves a voter page: the frontend runs in single mode, not host mode'
  ).toBe(404);

  const centralLogin = await page.goto(`${central}/admin/login`);
  expect(centralLogin?.status(), 'the central host admin.localhost does not serve the Admin App login').toBe(200);

  const bareRoot = await page.goto(`${bare}/`);
  expect(
    bareRoot?.status(),
    'bare localhost serves a page: the frontend runs in single mode, or localhost is a deployment host'
  ).toBe(404);

  await page.goto(`${tenant}/`);
  const authorizeStatus = await page.evaluate(async () => {
    const response = await fetch('/api/oidc/authorize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ intent: 'sign_in' })
    });
    return response.status;
  });
  expect(authorizeStatus, 'the tenant host did not start the identity provider flow').toBe(200);

  const stateCookie = (await context.cookies(tenant)).find((cookie) => cookie.name === STATE_COOKIE);
  expect(
    stateCookie,
    'the browser did not keep the Secure flow cookie on the plain-http tenant host e2e.localhost'
  ).toBeDefined();
  expect(stateCookie?.secure, 'the flow cookie is not Secure').toBe(true);
  expect(stateCookie?.domain, 'the flow cookie is not host-only on the tenant host').toBe('e2e.localhost');
});

test('central bank-id: a registration on the tenant host returns through the central host and is signed in there alone', async ({
  page,
  context
}) => {
  const tenant = runOriginFromEnv();
  const gate = createContestantIdentityProviderGate(page);
  const termsOfUse = createContestantTermsOfUsePage(page);
  const visited = recordNavigations(page);
  const flowCookieDomains: Array<string> = [];

  const sub = await identityProviderFlow.mintIdentity(context, { outcome: 'success' });
  await identityProviderFlow.startIdentityProviderFlow(page, {
    entityType: 'candidate',
    atProvider: async () => {
      for (const cookie of await context.cookies())
        if (cookie.name.startsWith(FLOW_COOKIE_PREFIX)) flowCookieDomains.push(cookie.domain);
    }
  });
  await gate.expectShown({ variant: 'new', addressState: 'none', asks: 'email' });
  await gate.giveAddress(identityProviderFlow.freshAddress());
  await gate.pressContinue();
  await termsOfUse.expectShown();
  await termsOfUse.acceptAndAdvance();
  await identityProviderFlow.expectOwnEntityHome(page, sub);

  expect(new URL(page.url()).origin, 'the flow lands on the tenant host').toBe(tenant);
  expectReturnedThroughCentral(visited, tenant);
  await expectSessionOnTenantOnly(context, tenant);
  expect(flowCookieDomains.length, 'flow cookies the authorize step set').toBeGreaterThan(0);
  expect(
    flowCookieDomains.filter((domain) => domain !== new URL(tenant).hostname),
    'flow cookies that are not host-only on the tenant host'
  ).toEqual([]);
});

test('central bank-id: an identity that registered signs in through the central host in a fresh browser', async ({
  page,
  browser
}) => {
  const tenant = runOriginFromEnv();
  const sub = await identityProviderFlow.registerWithIdentityProvider(page, {
    address: identityProviderFlow.freshAddress()
  });

  const signInContext = await tenantContext(browser, tenant);
  try {
    const signInPage = await signInContext.newPage();
    const visited = recordNavigations(signInPage);
    await selectIdentity(signInContext, sub);
    await identityProviderFlow.signInWithIdentityProvider(signInPage);
    await identityProviderFlow.expectOwnEntityHome(signInPage, sub);
    await createContestantIdentityProviderGate(signInPage).expectGone();
    expect(new URL(signInPage.url()).origin, 'the sign-in lands on the tenant host').toBe(tenant);
    expectReturnedThroughCentral(visited, tenant);
    await expectSessionOnTenantOnly(signInContext, tenant);
  } finally {
    await signInContext.close();
  }
});

test('central bank-id: a project given a subdomain during the run registers on its own host with no change to the provider', async ({
  browser
}) => {
  const third = `http://${THIRD_PROJECT_LABEL}.localhost:${new URL(runOriginFromEnv()).port}`;
  const thirdClient = new SupabaseAdminClient(undefined, undefined, THIRD_PROJECT_ID);

  const host = await createThirdProject(thirdClient);
  expect(host, 'the third project’s host').toBe(new URL(third).hostname);

  const thirdContext = await tenantContext(browser, third);
  try {
    const page = await thirdContext.newPage();
    const root = await page.goto('/');
    expect(root?.status(), 'the third project’s host is served').toBe(200);
    expect(extractServedProjectId((await root?.text()) ?? ''), 'the project the third host serves').toBe(
      THIRD_PROJECT_ID
    );

    const visited = recordNavigations(page);
    const sub = await identityProviderFlow.mintIdentity(thirdContext, { outcome: 'success' });
    await identityProviderFlow.startIdentityProviderFlow(page, { entityType: 'candidate' });
    await createContestantIdentityProviderGate(page).expectShown({
      variant: 'new',
      addressState: 'none',
      asks: 'email'
    });

    expect(new URL(page.url()).origin, 'the flow lands on the third project’s host').toBe(third);
    expectReturnedThroughCentral(visited, third);
    await expectSessionOnTenantOnly(thirdContext, third);
    const accountId = await thirdClient.authUserIdForIdentity(sub);
    expect(accountId !== undefined, 'an account exists for the identity').toBe(true);
    expect(
      await thirdClient.candidateIdsForUser(accountId!),
      'candidates the identity edits in the third project'
    ).toHaveLength(1);
    expect(
      await new SupabaseAdminClient().candidateIdsForUser(accountId!),
      'candidates the identity edits in the suite project'
    ).toHaveLength(0);
  } finally {
    await thirdContext.close();
    await removeThirdProject();
  }
});

test('central bank-id: a signed state naming a host no project holds is refused by the central host', async ({
  page
}) => {
  const tenant = runOriginFromEnv();
  const port = new URL(tenant).port;
  const unmapped = `http://nowhere-${randomUUID().slice(0, 8)}.localhost:${port}`;

  const refused = await page.goto(centralCallbackUrl('x', signState(unmapped, resolveE2eProjectId())));
  expect(refused?.status(), 'the central host’s answer to a state naming an unmapped host').toBe(400);
  expect(refused?.request().redirectedFrom() ?? null, 'the answer came after a redirect').toBeNull();
  expect(refused?.headers()['location'], 'the refusal’s Location').toBeUndefined();
  expect(await refused?.text(), 'the refusal’s body').toBe('');

  // The same signing, naming the suite's tenant host, is relayed: the refusal above is the host's, not the signature's.
  const relayed = page.waitForResponse(
    (response) => new URL(response.url()).pathname === CENTRAL_CALLBACK_PATH && response.request().isNavigationRequest()
  );
  await page.goto(centralCallbackUrl('x', signState(tenant, resolveE2eProjectId())));
  expect((await relayed).status(), 'the central host’s answer to a state naming the suite’s tenant host').toBe(303);
  expect(new URL(page.url()).origin, 'the relay leads to the tenant host').toBe(tenant);
});

test('central bank-id: a state changed in its payload is refused by the central host', async ({ page, context }) => {
  await page.goto('/');
  await identityProviderFlow.mintIdentity(context, { outcome: 'success' });
  const returned = new URL(await captureProviderReturn(page, { intent: 'sign_in' }));
  const refused = await page.goto(
    centralCallbackUrl(returned.searchParams.get('code') ?? '', changePayload(returned.searchParams.get('state') ?? ''))
  );
  expect(refused?.status(), 'the central host’s answer to a changed state').toBe(400);
  expect(refused?.headers()['location'], 'the refusal’s Location').toBeUndefined();
  expect(await refused?.text(), 'the refusal’s body').toBe('');
});

test('central bank-id: a code and state opened in another browser end on invalid_state and register nobody', async ({
  page,
  context,
  browser
}) => {
  const tenant = runOriginFromEnv();
  await page.goto('/');
  const sub = await identityProviderFlow.mintIdentity(context, { outcome: 'success' });
  const returned = await captureProviderReturn(page, { entityType: 'candidate' });

  const otherContext = await tenantContext(browser, tenant);
  try {
    const otherPage = await otherContext.newPage();
    const visited = recordNavigations(otherPage);
    await otherPage.goto(returned);
    const errorPage = createContestantIdentityProviderErrorPage(otherPage);
    await errorPage.expectShown('retry');
    await errorPage.expectCode('invalid_state');
    expect(new URL(otherPage.url()).origin, 'the error screen is the tenant’s').toBe(tenant);
    expectReturnedThroughCentral(visited, tenant);
    expect(await sessionCookieCount(otherContext, tenant), 'session cookies on the tenant host').toBe(0);
  } finally {
    await otherContext.close();
  }
  await identityProviderFlow.expectNoAccountFor(sub);
});
