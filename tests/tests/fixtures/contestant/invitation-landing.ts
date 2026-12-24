/**
 * @file Composition root for the invitation landing spec.
 *
 * Consumed by `specs/contestant/invitation-landing.spec.ts`: where a claim lands a user in the browser.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the invitation flow, bound to the landing spec's own address prefix, the confirm page a mailed link opens, the two login pages a claimed project-scope promise is let in or refused at, the Admin App's and the Contestant App's, and the Admin App's contestant list, where a project role that signs in through the Contestant App lands.
 *   - `expect` — re-exported from @playwright/test.
 *
 * The invitation flow is worker-scoped, so `beforeAll`, `afterEach` and `afterAll` speak in its steps too. The page fixtures are test-scoped.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect, test as base } from '@playwright/test';
import { createAuthConfirmPage } from './authConfirmPage.fixture';
import { createContestantLoginPage } from './contestantLoginPage.fixture';
import { INVITATION_LANDING_ADDRESS_PREFIX } from '../../utils/invitationConstants';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { createAdminContestantsList } from '../admin/adminContestants.fixture';
import { createAdminLoginPage } from '../admin/adminLoginPage.fixture';
import { createInvitationFlow } from '../shared/invitationFlow.fixture';
import type { AdminContestantsListFixture } from '../admin/adminContestants.fixture';
import type { AdminLoginPageFixture } from '../admin/adminLoginPage.fixture';
import type { InvitationFlowFixture } from '../shared/invitationFlow.fixture';
import type { AuthConfirmPageFixture } from './authConfirmPage.fixture';
import type { ContestantLoginPageFixture } from './contestantLoginPage.fixture';

type InvitationLandingFixtures = {
  adminContestantsList: AdminContestantsListFixture;
  adminLoginPage: AdminLoginPageFixture;
  authConfirmPage: AuthConfirmPageFixture;
  contestantLoginPage: ContestantLoginPageFixture;
};

type InvitationLandingWorkerFixtures = {
  invitationFlow: InvitationFlowFixture;
};

export const test = base.extend<InvitationLandingFixtures, InvitationLandingWorkerFixtures>({
  invitationFlow: [
    async ({}, use) => {
      await use(createInvitationFlow(new SupabaseAdminClient(), { addressPrefix: INVITATION_LANDING_ADDRESS_PREFIX }));
    },
    { scope: 'worker' }
  ],
  adminContestantsList: async ({ page }, use) => {
    await use(createAdminContestantsList(page));
  },
  adminLoginPage: async ({ page }, use) => {
    await use(createAdminLoginPage(page));
  },
  authConfirmPage: async ({ page }, use) => {
    await use(createAuthConfirmPage(page));
  },
  contestantLoginPage: async ({ page }, use) => {
    await use(createContestantLoginPage(page));
  }
});

export { expect };
