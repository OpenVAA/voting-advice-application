/**
 * @file perm-project-limits.spec.ts — a project that whoever operates the deployment has suspended or put on a plan.
 *
 * Runs in the project `perm-closed-project`, on the dataset its setup seeds, after `perm-closed-project.spec.ts`: a suspension closes the one project the dev server serves, so no other spec may run beside it. The project runs with one worker.
 *
 * What it pins:
 * - A suspended project shows a visitor the maintenance page although it is set open, its Admin App says so on the home page and in the settings, and a resumed project is open again.
 * - A plan without branding and without hiding the credit: the stored brand and the stored `footer.showCredit: false` have no effect, and the Admin App says so where they are set. Without the plan both apply.
 * - Visits to the questions are counted once per browser. Once the elections are over and the plan's visits are used, a new browser is shown that the app is full, while one that was let in before goes on.
 *
 * Restore: `beforeAll` opens the project and `afterAll` resumes it, takes its plan away, deletes the plan and puts back the settings row and the elections' dates and removes the admin. What the project has used stays, so the visits a test allows are counted from there.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 */

import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminSettings } from '../../fixtures/admin/adminSettings.fixture';
import { expectProjectThemeCount } from '../../utils/branding';
import { buildRoute } from '../../utils/buildRoute';
import { linkWithSelection } from '../../utils/keptSelection';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { TEST_PASSWORD } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion, walkVoterStages } from '../../utils/voterNavigation';
import type { Browser, Locator, Page } from '@playwright/test';

const PLAN = 'e2e-limits';
const SUSPENSION = 'e2e';
const ADMIN = { email: 'e2e-perm-limits-admin@test.openvaa.local', password: TEST_PASSWORD };
const projectId = resolveE2eProjectId();
const { admin, shared, voter } = testIds;

const client = new SupabaseAdminClient();
let settings: Record<string, unknown>;
let elections: Array<Record<string, unknown>>;

/** Call a function of the database that only an operator of the deployment may call, with the service role. */
async function operate(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await createServiceRoleClient(supabaseUrl(), supabaseSecretKey()).rpc(name, args);
  if (error) throw new Error(`${name} failed: ${error.message}`);
  return data;
}

/** Put the project on a plan with these limits and features. */
async function givePlan(limits: Record<string, number>, features: Array<string> | null): Promise<void> {
  await operate('save_plan', {
    p_key: PLAN,
    p_name: 'E2E limits',
    p_limits: limits,
    p_features: features,
    p_is_default: false
  });
  await operate('set_project_plan', { p_project_id: projectId, p_plan_key: PLAN });
}

/** How many visits of a project on a plan with a limit of them have been counted. */
async function countedVisits(): Promise<number> {
  const { limits } = (await operate('project_entitlements', { p_project_id: projectId })) as {
    limits: Array<{ key: string; used: number }>;
  };
  const visits = limits.find(({ key }) => key === 'voter_sessions');
  if (!visits) throw new Error('the plan limits no visits');
  return visits.used;
}

/** A page of its own, signed in as the project's admin. The caller closes its context. */
async function signedInAdminPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInToAdminApp(page, ADMIN);
  return page;
}

/** The link of the footer's line that says what the app is made with. */
function credit(page: Page): Locator {
  return page.getByRole('link', { name: 'OpenVAA', exact: true });
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await client.ensureProject();
  await client.unregisterUser(ADMIN.email);
  await client.forceRegisterAdmin(ADMIN.email, ADMIN.password);
  settings = await client.requireAppSettings();
  elections = await client.rowsOf('elections');
});

test.afterAll(async () => {
  await operate('resume_project', { p_project_id: projectId, p_reason: SUSPENSION });
  await operate('set_project_plan', { p_project_id: projectId, p_plan_key: null });
  await operate('delete_plan', { p_key: PLAN });
  await client.replaceAppSettings(settings);
  for (const { id, election_date } of elections) await client.update('elections', String(id), { election_date });
  await client.unregisterUser(ADMIN.email);
});

test('a suspended project is closed to voters, and its Admin App says so', async ({ browser, page }) => {
  const adminPage = await signedInAdminPage(browser);
  await operate('suspend_project', { p_project_id: projectId, p_reason: SUSPENSION });

  await page.goto('/en');
  await expect(page.getByTestId(shared.maintenancePage)).toBeVisible();
  for (const route of ['AdminAppHome', 'AdminAppSettings'] as const) {
    await adminPage.goto(buildRoute({ route, locale: 'en' }));
    await expect(adminPage.getByTestId(admin.suspended)).toBeVisible();
  }

  await operate('resume_project', { p_project_id: projectId, p_reason: SUSPENSION });
  await page.goto('/en');
  await expect(page.getByTestId(voter.home.startButton)).toBeVisible();
  await adminPage.goto(buildRoute({ route: 'AdminAppHome', locale: 'en' }));
  await expect(adminPage.getByRole('link', { name: 'Jobs Monitoring' })).toBeVisible();
  await expect(adminPage.getByTestId(admin.suspended)).toHaveCount(0);
  await adminPage.context().close();
});

test('what a plan leaves out has no effect, and the Admin App says so', async ({ browser, page }) => {
  await client.updateAppSettings({ footer: { showCredit: false } });
  await page.goto('/en');
  await expect(page.getByTestId(voter.home.startButton)).toBeVisible();
  await expectProjectThemeCount(page, 1);
  await expect(credit(page)).toHaveCount(0);

  await givePlan({}, []);
  await page.goto('/en');
  await expect(credit(page)).toBeVisible();
  await expectProjectThemeCount(page, 0);

  const adminPage = await signedInAdminPage(browser);
  await adminPage.goto(buildRoute({ route: 'AdminAppBranding', locale: 'en' }));
  await expect(adminPage.getByTestId(`${admin.planNotice}-branding`)).toBeVisible();
  await createAdminSettings(adminPage).openGroup('header');
  await expect(adminPage.getByTestId(`${admin.planNotice}-hide_credit`)).toBeVisible();
  await adminPage.context().close();
});

test('visits are counted once per browser, and refused once a finished project has used them', async ({
  browser,
  page
}) => {
  // Every one, because other datasets' elections can be in the project too.
  for (const { id } of elections) await client.update('elections', String(id), { election_date: '2020-01-01' });
  await givePlan({ voter_sessions: 0 }, null);
  const before = await countedVisits();
  await givePlan({ voter_sessions: before + 1 }, null);

  await navigateToFirstQuestion(page);
  await expect.poll(countedVisits).toBe(before + 1);

  const context = await browser.newContext();
  const latecomer = await context.newPage();
  // The link names what the first voter chose, so nothing is left to choose.
  await latecomer.goto(await linkWithSelection(page));
  await expect(latecomer.getByTestId(voter.full)).toBeVisible();
  await context.close();

  await page.reload();
  await walkVoterStages(page, ['question']);
  await expect(page.getByTestId(voter.full)).toHaveCount(0);
  expect(await countedVisits()).toBe(before + 1);
});
