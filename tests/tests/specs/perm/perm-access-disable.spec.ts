/**
 * @file perm-access-disable.spec.ts — the access-gating perm-chain spec.
 *
 * ONE access-gating perm covering all three `access.*` modes, the global `underMaintenance` slice included. The spec re-seeds the `app_settings` singleton per sub-test (perm-singleton pattern via `updateAppSettings`) so each mode is exercised against the same seeded dataset (`data-setup-perm-access-disable` → `perm-access-disable.ts`).
 *
 * Three access modes (all plain app-availability toggles — they gate the MaintenancePage display, NOT auth/authorization):
 *
 *   1. access.voterApp = false        — voter-app routes (`/`, `/elections`) render the MaintenancePage (root <main>
 *                                       + <h1>, voter start button HIDDEN); the contestant-app route stays available.
 *   2. access.contestantApp = false    — contestant-app route (`/contestant`) renders the MaintenancePage (the login screen is not rendered); the voter-app routes stay available.
 *   3. access.underMaintenance = true — NET-NEW global slice: BOTH the voter (`/`, `/elections`) AND candidate (`/contestant`) routes render the MaintenancePage simultaneously.
 *
 * Usage data while the voter app is closed: with `analytics.trackEvents` on and a voter grant (`dataCollection: granted`) stored on the device, the closed voter app shows no consent prompt and sends nothing to the relay, over a load and a further navigation; the control, the same seed with the voter app open, sends a `view`.
 *
 * The afterAll restores the seed's shipped base posture (voterApp:false, contestantApp:true, underMaintenance:false, trackEvents:false) so the singleton is not left mutated for any downstream perm node.
 *
 * Rigidity contract: every assertion is HARD — no expect.soft, no try/catch wrapping expect(), no .catch fallbacks. Testid-only via `testIds` (`getByRole('main')` / `heading` permitted per the maintenance-page pattern); the login screen is asserted through its page object.
 */

import { expect, test } from '@playwright/test';
import { ROUTE } from '../../../../apps/frontend/src/lib/routes/route';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import {
  CONSENT_PROMPT,
  createRelayCapture,
  describeBatches,
  expectNoRelayRequest,
  flushUntil,
  seedStoredPreferences
} from '../../fixtures/shared/relayCapture.fixture';
import { settleNetworkIdle, TIMEOUTS } from '../../helpers';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { BrowserContext, Page } from '@playwright/test';

/** A voter grant as the voter app stores it. */
const VOTER_GRANT = { dataCollection: { consent: 'granted', date: '2026-01-01T00:00:00.000Z' } };

/** Store a voter grant on the device and capture what the browser sends to the relay. */
async function armVoterGrant(context: BrowserContext): Promise<ReturnType<typeof createRelayCapture>> {
  await seedStoredPreferences(context, VOTER_GRANT);
  return createRelayCapture(context);
}

/** Load `path` and wait until the page has hydrated, so its flush points reach the root layout's listeners. */
async function loadHydrated(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('main')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
}

test.describe('perm-access-disable (EPERM-11)', () => {
  test.describe.configure({ mode: 'serial' });

  let client: SupabaseAdminClient;

  test.beforeAll(() => {
    client = new SupabaseAdminClient();
  });

  test.afterAll(async () => {
    // Restore the seed's shipped base posture so the singleton is clean for any downstream perm node (the per-app-notifications node re-points here).
    if (client) {
      await client.updateAppSettings({
        access: { voterApp: false, contestantApp: true, underMaintenance: false },
        analytics: { trackEvents: false }
      });
    }
  });

  test('voterApp disabled: / + /elections show maintenance; /contestant available', async ({ page }) => {
    await client.updateAppSettings({
      access: { voterApp: false, contestantApp: true, underMaintenance: false }
    });

    // GET /en — maintenance page on the voter-app root route.
    await page.goto('/en');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeHidden();

    // GET /en/elections — maintenance page on the voter-app elections route.
    await page.goto('/en/elections');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeHidden();

    // GET /en/contestant — NON-maintenance: the login screen renders.
    await page.goto('/en/contestant');
    await createContestantLoginPage(page).expectEntryShown();
  });

  test('contestantApp disabled: /contestant shows maintenance; / + /elections available', async ({ page }) => {
    await client.updateAppSettings({
      access: { voterApp: true, contestantApp: false, underMaintenance: false }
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
      access: { voterApp: true, contestantApp: true, underMaintenance: true }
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
  });

  test('voterApp disabled with trackEvents on and a stored voter grant: no consent prompt and no relay request', async ({
    context,
    page
  }) => {
    await client.updateAppSettings({
      access: { voterApp: false, contestantApp: true, underMaintenance: false },
      analytics: { trackEvents: true }
    });
    const capture = await armVoterGrant(context);

    // A load of the voter app's front page: the maintenance page, no prompt, nothing sent.
    await loadHydrated(page, '/en');
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeHidden();
    await expect(page.getByRole('dialog', { name: CONSENT_PROMPT })).toBeHidden();
    await expectNoRelayRequest(page, capture, 'the closed voter app sent batches after its front page loaded');

    // A navigation attempt to another voter route: still nothing.
    await loadHydrated(page, '/en/elections');
    await expect(page.getByRole('dialog', { name: CONSENT_PROMPT })).toBeHidden();
    await expectNoRelayRequest(page, capture, 'the closed voter app sent batches after a navigation attempt');
    expect(capture.getBatches(), 'relay requests from the closed voter app').toHaveLength(0);
  });

  test('voterApp open with the same seed (control): the voter app sends a view', async ({ context, page }) => {
    await client.updateAppSettings({
      access: { voterApp: true, contestantApp: true, underMaintenance: false },
      analytics: { trackEvents: true }
    });
    const capture = await armVoterGrant(context);

    await loadHydrated(page, '/en');
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await flushUntil(
      page,
      () => capture.getEvents().some((event) => event.name === 'view' && event.routeId === ROUTE.Home),
      'the open voter app sent no view of its front page under the stored grant'
    );
    expect(
      capture.getBatches().length,
      `relay requests from the open voter app: ${describeBatches(capture).join(' | ')}`
    ).toBeGreaterThanOrEqual(1);
  });
});
