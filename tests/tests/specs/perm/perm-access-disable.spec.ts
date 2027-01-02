/**
 * @file perm-access-disable.spec.ts — the access-gating perm-chain spec.
 *
 * ONE access-gating perm covering both `access.*` modes, the global `underMaintenance` slice included. The spec re-seeds the `app_settings` singleton per sub-test (perm-singleton pattern via `updateAppSettings`) so each mode is exercised against the same seeded dataset (`data-setup-perm-access-disable` → `perm-access-disable.ts`).
 *
 * Two access modes (both plain app-availability toggles — they gate the MaintenancePage display, NOT auth/authorization):
 *
 *   1. access.contestantApp = false    — contestant-app route (`/contestant`) renders the MaintenancePage (the login screen is not rendered); the voter-app routes stay available.
 *   2. access.underMaintenance = true — global slice: BOTH the voter (`/`, `/elections`) AND candidate (`/contestant`) routes render the MaintenancePage simultaneously; the confirm page of mailed links stays open.
 *
 * Under maintenance the Admin App stays open to an administrator, who ends the maintenance in its settings. Its home, whose badge then says so, is scanned in both themes.
 *
 * The Voter App's own maintenance page follows the project's `open_for_voters`, not a setting; `perm-closed-project.spec.ts` covers it.
 *
 * The afterAll restores the seed's shipped base posture (contestantApp:true, underMaintenance:false) so the singleton is not left mutated for any downstream perm node.
 *
 * Rigidity contract: every assertion is HARD — no expect.soft, no try/catch wrapping expect(), no .catch fallbacks. Testid-only via `testIds` (`getByRole('main')` / `heading` permitted per the maintenance-page pattern); the login screen is asserted through its page object.
 */

import { expect, test } from '@playwright/test';
import { signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminSettings } from '../../fixtures/admin/adminSettings.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { TEST_PASSWORD } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import { toScanEntry } from '../../utils/themedAxeScans';
import type { ThemedScanEntry } from '../../utils/themedAxeScans';

const ADMIN = { email: 'e2e-perm-access-admin@test.openvaa.local', password: TEST_PASSWORD };

/** The Admin App's home with the badge that says the apps are under maintenance. */
const HOME_SCAN: ThemedScanEntry = {
  name: 'admin-home-under-maintenance',
  routeId: 'AdminAppHome',
  contentTestId: 'admin-home-access',
  reach: async (page) => void (await page.goto(buildRoute({ route: 'AdminAppHome', locale: 'en' }))),
  proveReach: (page) => expect(page.getByTestId('admin-home-access')).toHaveAttribute('data-access', 'maintenance')
};
const DARK_LABEL = `${HOME_SCAN.name}-dark`;

test.describe('perm-access-disable (EPERM-11)', () => {
  test.describe.configure({ mode: 'serial' });

  let client: SupabaseAdminClient;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    await client.unregisterUser(ADMIN.email);
    await client.forceRegisterAdmin(ADMIN.email, ADMIN.password);
  });

  test.afterAll(async () => {
    // Restore the seed's shipped base posture so the singleton is clean for any downstream perm node (the per-app-notifications node re-points here).
    if (client) {
      await client.unregisterUser(ADMIN.email);
      await client.updateAppSettings({
        access: { contestantApp: true, underMaintenance: false }
      });
    }
  });

  test('contestantApp disabled: /contestant shows maintenance; / + /elections available', async ({ page }) => {
    await client.updateAppSettings({
      access: { contestantApp: false, underMaintenance: false }
    });

    // GET /en/contestant — maintenance page on the contestant-app route.
    await page.goto('/en/contestant');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await createContestantLoginPage(page).expectEntryNotShown();

    // GET /en — NON-maintenance: voter home renders with the start button visible.
    await page.goto('/en');
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();

    // GET /en/elections — NON-maintenance: generic main landmark renders.
    await page.goto('/en/elections');
    await expect(page.getByRole('main')).toBeVisible();
  });

  test('underMaintenance: BOTH voter + contestant apps show maintenance simultaneously', async ({ page }) => {
    await client.updateAppSettings({
      access: { contestantApp: true, underMaintenance: true }
    });

    // GET /en — voter root under global maintenance: MaintenancePage, start hidden.
    await page.goto('/en');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeHidden();

    // GET /en/elections — voter elections under global maintenance.
    await page.goto('/en/elections');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeHidden();

    // GET /en/contestant — contestant app under global maintenance: the login screen is not rendered.
    await page.goto('/en/contestant');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await createContestantLoginPage(page).expectEntryNotShown();

    // The confirm page of a mailed link stays open, since administrators sign in through it. Opening it verifies nothing, so any token shows it.
    await page.goto('/auth/confirm?token_hash=perm-access-disable&type=recovery');
    await expect(page.getByTestId(testIds.auth.confirm.continue)).toBeVisible();
  });

  test('underMaintenance: the Admin App stays open, and ending the maintenance there opens the voter app', async ({
    page,
    browser
  }, testInfo) => {
    await client.updateAppSettings({ access: { contestantApp: true, underMaintenance: true } });
    await page.goto('/en');
    await expect(page.getByTestId(testIds.shared.maintenancePage)).toBeVisible();

    await signInToAdminApp(page, ADMIN);
    await assertAxeScan(page, toScanEntry(HOME_SCAN, HOME_SCAN.name, false), testInfo, HOME_SCAN.name);
    const dark = await browser.newContext({ colorScheme: 'dark', storageState: await page.context().storageState() });
    const darkPage = await dark.newPage();
    await assertAxeScan(darkPage, toScanEntry(HOME_SCAN, DARK_LABEL, true), testInfo, DARK_LABEL);
    await dark.close();

    const settings = createAdminSettings(page);
    await settings.openGroup('access');
    await settings.setting('access.underMaintenance').uncheck();
    await settings.save();
    await page.goto('/en');
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();
  });
});
