import { expect, test } from '@playwright/test';
import { removeIdentityProviderUsersAndEntities } from '../../fixtures/shared/identityProviderFlow.fixture';
import { runTeardownAsserted } from '../../setup/shared/assertTeardown';
import { setupFromTemplate } from '../../setup/shared/setupFromTemplate';
import { extractServedProjectId } from '../../support/servedProject';
import { centralOriginFromEnv, runOriginFromEnv } from '../../utils/runOrigin';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';

/**
 * # Bank ID through the central host, with the frontend in host mode
 *
 * A throwaway, tightly scoped test outside the canonical suite: it runs only in the opt-in project `scratch-central-bank-id`, under `PLAYWRIGHT_FRONTEND_HOST_MODE`, with the wrapper serving the frontend in host mode on `*.localhost:5173`: the suite project on its tenant host `e2e.localhost`, the central host `admin.localhost`. To be integrated into the canonical suite at milestone close (see phase 274).
 *
 * The first test fails by name when the frontend is not served in host mode: the tenant host must serve the suite project, the central host must refuse a voter page and serve the Admin App's login, bare `localhost` must serve nothing, and the identity provider's flow cookie, which is `Secure`, must be kept by the browser on the plain-http tenant host.
 *
 * The tests run in file order in one worker, and each is independent of the others' outcome.
 *
 * ## What it writes
 *
 * What the `data-setup-identity-provider` project seeds in the canonical suite, which this project does not depend on: the `perm-identity-provider` dataset under the `e2e-bankauth-idp-` prefix, with the candidates' registration modes stated in full, which replaces the stored settings row whole. `beforeAll` first removes the users and entities an earlier run left; `afterAll` removes the dataset, asserting the rows are gone, and those users and entities again. Both are idempotent, so a worker restarted after a failed test seeds again safely. In a scoped run nothing else writes the settings row.
 */

const DATASET_PREFIX = 'e2e-bankauth-idp-';

/** The flow cookie the authorize step sets; its value is the signed state. */
const STATE_COOKIE = 'oidc_state';

test.beforeAll(async () => {
  await setupFromTemplate('perm-identity-provider', {
    appSettingsOverride: {
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['identity_provider', 'email', 'code'] } } }
    }
  });
  await removeIdentityProviderUsersAndEntities(new SupabaseAdminClient());
});

test.afterAll(async () => {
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
