import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { accessTokenOf, signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { TIMEOUTS } from '../../helpers';
import { rpcAs } from '../../utils/authApi';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import {
  DOWNSTREAM_FIXTURE_ADDRESS_PREFIX as ADDRESS_PREFIX,
  freshInvitationAddress,
  freshPassword
} from '../../utils/invitationConstants';
import { localePath } from '../../utils/localePath';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { toScanEntry } from '../../utils/themedAxeScans';
import type { APIRequestContext, Page } from '@playwright/test';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';
import type { ThemedScanEntry } from '../../utils/themedAxeScans';

/**
 * # The downstream fixture, served
 *
 * It runs only in the opt-in project `downstream-fixture`, under `PLAYWRIGHT_DOWNSTREAM_FIXTURE`, with the dev server serving `tests/downstream-fixture/instance/` as its overlay: the overlay adds a navigation entry, messages and a project selection that no default run serves.
 *
 * As an admin of the suite's project, it checks the fixture's navigation entry and page, the page's reads of the caller's projects and of the pending tasks across them against the same RPCs called with the admin's own session, the Finnish texts, the project selection, the `ping` action and the redirect of a signed-out caller to the login page, an unknown page, the asset, the endpoint `preview` with and without an accepted token, and axe on the page and on the open menu in light and dark. The first test fails by name when the served app does not carry the fixture.
 *
 * ## What it writes
 *
 * One admin of the suite's project, under the spec's own address prefix. `beforeAll` removes what an interrupted run left under the prefix and makes the admin; `afterAll` removes it and asserts that no user is left under the prefix.
 */

// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });

/** The fixture's message files. */
const MESSAGES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../downstream-fixture/instance/messages'
);

/** How many rows of the combined queue's first page the fixture's page shows. */
const FIRST_ROWS = 5;

/** The page size `listPendingTasksAcross` reads with. */
const PENDING_TASKS_PAGE_SIZE = 50;

/** The page's address in the default locale; another locale's prefix goes before it. */
const OVERVIEW_ROUTE = '/admin/ext/overview';

const svc = new SupabaseAdminClient();

let persona: Persona;
let accessToken = '';

test.beforeAll(async () => {
  await svc.removeUsersByEmailPrefix(ADDRESS_PREFIX);
  persona = { email: freshInvitationAddress(ADDRESS_PREFIX), password: freshPassword() };
  await svc.forceRegisterAdmin(persona.email, persona.password);
  accessToken = await accessTokenOf(persona);
});

test.afterAll(async () => {
  await svc.removeUsersByEmailPrefix(ADDRESS_PREFIX);
  expect(await svc.countUsersByEmailPrefix(ADDRESS_PREFIX)).toBe(0);
});

/**
 * A message of the fixture's `ext.fixture` namespace, read from its file in any of the spellings a file may use.
 *
 * @param key - The key below `ext.fixture`, such as `title`.
 * @param locale - The locale whose file is read.
 */
function fixtureMessage(key: string, locale = 'en'): string {
  const flat = flatten(JSON.parse(fs.readFileSync(path.join(MESSAGES_DIR, `${locale}.json`), 'utf8')));
  const message = flat[`ext.fixture.${key}`];
  expect(typeof message, `ext.fixture.${key} in ${locale}.json`).toBe('string');
  return String(message);
}

/** A nested message object flattened to dotted keys. */
function flatten(value: unknown, prefix = ''): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return { [prefix]: value };
  return Object.entries(value).reduce<Record<string, unknown>>(
    (flat, [key, child]) => ({ ...flat, ...flatten(child, prefix ? `${prefix}.${key}` : key) }),
    {}
  );
}

/**
 * Sign the admin in and open the fixture's page.
 *
 * @param page - A page with no session.
 * @param locale - The locale to open the page in.
 */
async function openOverview(page: Page, locale = 'en'): Promise<void> {
  await signInToAdminApp(page, persona);
  await page.goto(`${localePath(locale)}${OVERVIEW_ROUTE}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('fixture-overview')).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/** The values of an attribute over every element of a test id, in document order. */
async function attributesOf(page: Page, testId: string, attribute: string): Promise<Array<string | null>> {
  return page
    .getByTestId(testId)
    .evaluateAll((elements, name) => elements.map((element) => element.getAttribute(name)), attribute);
}

/** The answer to a posted `ping` action. */
interface PingAnswer {
  outcome: 'redirect' | 'refused' | 'answered';
  body: string;
  /** The path a redirect leads to, without its query. */
  redirectPath?: string;
}

/**
 * Post the `ping` action, as a browser posting the page's form from the app's own origin would, and classify the answer: `redirect` for a redirect, `refused` for a failure, `answered` when the action's answer came back.
 *
 * @param request - The request context of the caller, with or without a session.
 * @param baseURL - The app's origin.
 */
async function postPing(request: APIRequestContext, baseURL: string): Promise<PingAnswer> {
  const response = await request.post(`${OVERVIEW_ROUTE}?/ping`, {
    headers: { origin: new URL(baseURL).origin, accept: 'application/json', 'x-sveltekit-action': 'true' },
    form: { probe: '1' },
    maxRedirects: 0
  });
  const body = await response.text();
  const pathOf = (target?: string): string | undefined => (target ? new URL(target, baseURL).pathname : undefined);
  if (response.status() >= 300 && response.status() < 400)
    return { outcome: 'redirect', body, redirectPath: pathOf(response.headers()['location']) };
  const parsed = safeJson(body) as { type?: string; location?: string } | null;
  if (parsed?.type === 'redirect') return { outcome: 'redirect', body, redirectPath: pathOf(parsed.location) };
  if (response.status() >= 400 || parsed?.type === 'failure' || parsed?.type === 'error')
    return { outcome: 'refused', body };
  return { outcome: 'answered', body };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The scan entry of the fixture's page. */
const SCAN_ENTRY: ThemedScanEntry = {
  name: 'downstream-fixture-overview',
  routeId: 'AdminAppExtension',
  contentTestId: 'fixture-projects-table',
  reach: (page) => openOverview(page),
  proveReach: async (page) => {
    await expect(page.getByRole('heading', { level: 1, name: fixtureMessage('title') })).toBeVisible();
  }
};

/** The scan entry of the Admin App's open menu, which holds the fixture's project selection and navigation entry. */
const MENU_SCAN_ENTRY: ThemedScanEntry = {
  name: 'downstream-fixture-menu',
  routeId: 'AdminAppExtension',
  contentTestId: 'fixture-project-selection',
  reach: async (page) => {
    await openOverview(page);
    await createNavMenu(page).openMobileNav();
  },
  proveReach: async (page) => {
    const links = page.getByTestId('fixture-project-link');
    await expect(links).toHaveCount(1);
    await expect(links).toBeVisible();
  }
};

test('downstream fixture: the navigation entry is shown with its label and opens the page', async ({ page }) => {
  await signInToAdminApp(page, persona);
  const menu = createNavMenu(page);
  await menu.openMobileNav();
  const entry = menu.items().filter({ hasText: fixtureMessage('nav') });
  await expect(entry, 'the fixture navigation entry: is the app serving the downstream fixture?').toHaveCount(1);
  await entry.click();
  await expect(page).toHaveURL((url) => url.pathname === OVERVIEW_ROUTE);
  await expect(page.getByRole('heading', { level: 1, name: fixtureMessage('title') })).toBeVisible({
    timeout: TIMEOUTS.slowPage
  });
  await expect(page.getByTestId('fixture-failure')).toHaveCount(0);
});

test("downstream fixture: the page lists the caller's projects as get_user_projects answers them", async ({ page }) => {
  const answer = await rpcAs('get_user_projects', {}, accessToken);
  expect(answer.status, 'get_user_projects').toBe(200);
  const projects = answer.body as Array<{ project_id: string; name: string }>;
  expect(projects.length).toBeGreaterThan(0);
  await openOverview(page);
  await expect(page.getByTestId('fixture-project-row')).toHaveCount(projects.length);
  expect((await attributesOf(page, 'fixture-project-name', 'data-project-id')).sort()).toEqual(
    projects.map(({ project_id }) => project_id).sort()
  );
  await expect(page.getByTestId('fixture-project-name')).toHaveText(
    [...projects].sort((a, b) => a.name.localeCompare(b.name)).map(({ name }) => name),
    { useInnerText: true }
  );
});

test('downstream fixture: the page shows the total and first rows of admin_pending_tasks_across', async ({ page }) => {
  const answer = await rpcAs(
    'admin_pending_tasks_across',
    { p_project_ids: null, p_kind: null, p_search: null, p_offset: 0, p_limit: PENDING_TASKS_PAGE_SIZE },
    accessToken
  );
  expect(answer.status, 'admin_pending_tasks_across').toBe(200);
  const across = answer.body as { total: number; rows: Array<{ project_id: string; task: { kind: string } }> };
  const first = across.rows.slice(0, FIRST_ROWS);
  expect(first.length, 'the base dataset has pending tasks').toBeGreaterThan(0);
  await openOverview(page);
  await expect(page.getByTestId('fixture-queue-total')).toHaveAttribute('data-total', String(across.total));
  await expect(page.getByTestId('fixture-queue-row')).toHaveCount(first.length);
  expect(await attributesOf(page, 'fixture-queue-project', 'data-project-id')).toEqual(
    first.map(({ project_id }) => project_id)
  );
  expect(await attributesOf(page, 'fixture-queue-kind', 'data-kind')).toEqual(first.map(({ task }) => task.kind));
});

test('downstream fixture: the page is in Finnish under /fi/', async ({ page }) => {
  await openOverview(page, 'fi');
  await expect(page.getByRole('heading', { level: 1, name: fixtureMessage('title', 'fi') })).toBeVisible();
  await expect(page.getByTestId('fixture-mark')).toHaveAttribute('alt', fixtureMessage('mark', 'fi'));
});

test('downstream fixture: the project selection lists the suite project, current and with a reloading link', async ({
  page
}) => {
  await openOverview(page);
  const menu = createNavMenu(page);
  await menu.openMobileNav();
  await expect(menu.menu.getByTestId('fixture-project-selection')).toBeVisible();
  const links = menu.menu.getByTestId('fixture-project-link');
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAttribute('data-project-id', resolveE2eProjectId());
  await expect(links).toHaveAttribute('aria-current', 'true');
  await expect(links).toHaveAttribute('data-sveltekit-reload', '');
  await expect(links).toHaveAttribute('href', '/admin');
});

test('downstream fixture: the ping action answers on the page, and a signed-out post reaches no downstream code', async ({
  page,
  playwright,
  baseURL
}) => {
  await openOverview(page);
  await expect(page.getByTestId('fixture-ping-answer')).not.toContainText(fixtureMessage('ping.answer'));
  await page.getByTestId('fixture-ping-submit').click();
  await expect(page.getByTestId('fixture-ping-answer')).toContainText(fixtureMessage('ping.answer'));

  // The same post under the admin's session is answered, so the signed-out answer below is due to the missing session.
  const signedIn = await postPing(page.request, baseURL!);
  expect(signedIn.outcome).toBe('answered');
  expect(signedIn.body).toContain('pong');

  const anonymous = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const signedOut = await postPing(anonymous, baseURL!);
  await anonymous.dispose();
  expect(signedOut.outcome).toBe('redirect');
  expect(signedOut.redirectPath).toBe(buildRoute({ route: 'AdminAppLogin', locale: 'en' }));
  expect(signedOut.body).not.toContain('pong');
});

test('downstream fixture: an unknown page answers 404, and the /ext/ asset is served as SVG', async ({
  page,
  request
}) => {
  await signInToAdminApp(page, persona);
  const missing = await page.goto('/admin/ext/no-such-page');
  expect(missing?.status()).toBe(404);
  const asset = await request.get('/ext/fixture-mark.svg');
  expect(asset.status()).toBe(200);
  expect(asset.headers()['content-type']).toContain('image/svg+xml');
});

test('downstream fixture: the endpoint previews an import for the user of a token, and writes nothing', async ({
  request
}) => {
  const externalId = 'downstream-fixture-preview';
  const post = (projectId: string, token?: string) =>
    request.post(`/api/ext/preview/${projectId}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      data: {
        format: 'openvaa-project',
        version: 1,
        constituencies: [{ external_id: externalId, name: { en: 'Preview' } }]
      }
    });

  const preview = await post(resolveE2eProjectId(), accessToken);
  expect(preview.status()).toBe(200);
  expect(await preview.json()).toMatchObject({
    type: 'preview',
    rows: [{ kind: 'constituency', external_id: externalId, outcome: 'create' }]
  });
  const { data } = await svc.findData('constituencies', { externalId: { $eq: externalId } });
  expect(data).toEqual([]);

  const refused = await post(resolveE2eProjectId());
  expect(refused.status()).toBe(401);
  expect(refused.headers()['www-authenticate']).toContain('/api/ext/preview/metadata');
  expect((await post(resolveE2eProjectId(), `${accessToken.slice(0, -4)}AAAA`)).status()).toBe(401);
  expect((await post('00000000-0000-0000-0000-00000000dead', accessToken)).status()).toBe(404);
  expect((await request.delete('/api/ext/preview')).status()).toBe(405);
  expect((await request.get('/api/ext/no-such-endpoint')).status()).toBe(404);
});

test('downstream fixture: the page of connected programs is absent while the deployment has not switched it on', async ({
  page
}) => {
  await signInToAdminApp(page, persona);
  const response = await page.goto(buildRoute({ route: 'AdminAppPrograms', locale: 'en' }));
  expect(response?.status()).toBe(404);
});

test('downstream fixture: axe reports no violation on the page (light)', async ({ page }, testInfo) => {
  await assertAxeScan(page, toScanEntry(SCAN_ENTRY, SCAN_ENTRY.name, false), testInfo, SCAN_ENTRY.name);
});

test('downstream fixture: axe reports no violation on the open menu (light)', async ({ page }, testInfo) => {
  await assertAxeScan(page, toScanEntry(MENU_SCAN_ENTRY, MENU_SCAN_ENTRY.name, false), testInfo, MENU_SCAN_ENTRY.name);
});

test.describe(() => {
  test.use({ colorScheme: 'dark' });

  test('downstream fixture: axe reports no violation on the page (dark)', async ({ page }, testInfo) => {
    const label = `${SCAN_ENTRY.name}-dark`;
    await assertAxeScan(page, toScanEntry(SCAN_ENTRY, label, true), testInfo, label);
  });

  test('downstream fixture: axe reports no violation on the open menu (dark)', async ({ page }, testInfo) => {
    const label = `${MENU_SCAN_ENTRY.name}-dark`;
    await assertAxeScan(page, toScanEntry(MENU_SCAN_ENTRY, label, true), testInfo, label);
  });
});
