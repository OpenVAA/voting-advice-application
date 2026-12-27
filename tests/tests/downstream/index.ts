/**
 * What a downstream repository's own specs, in `instance/e2e/`, import from upstream's test code. The downstream contract page names this module as the one test helper a downstream relies on, so an export is not renamed or removed without a change there. This module re-exports; it holds no logic.
 */

/** The Admin App's page that asks for a mailed sign-in or recovery link. */
export { createAdminForgotPasswordPage } from '../fixtures/admin/admin-account-flows';
/** The Admin App's second-factor view of an account with no factor: sets one up on the page and answers its secret. */
export { setUpSecondFactor } from '../fixtures/admin/admin-account-flows';
/** The Admin App's sign-in page. */
export { createAdminLoginPage } from '../fixtures/admin/adminLoginPage.fixture';
/** The Admin App's gate where a user with no password sets one. */
export { createAdminSetPasswordGate } from '../fixtures/admin/adminSetPasswordGate.fixture';
/** The check that the run is served in host mode, the mapping of a label to a project as its verified subdomain host, and the one link mailed to an address by the central host. */
export { expectHostModeRun, mapSubdomain, theOneCentralLink } from '../fixtures/host-mode/hostMode.fixture';
/** The navigation menu of the Admin App and the other apps. */
export { createNavMenu } from '../fixtures/shared/navMenu.fixture';
/** The WCAG 2.1 AA scan of the page as it stands, with the check that no message key is shown untranslated. */
export { assertAxeScan } from '../utils/axeScan';
/** A password no other run has used, and the subject of the mail that carries a sign-in link. */
export { freshPassword, SIGN_IN_LINK_EMAIL_SUBJECT } from '../utils/invitationConstants';
/** Opens a mailed link and presses Continue. */
export { openMailedLink } from '../utils/mailedLink';
/** The mail catcher: a search, one message read whole, and the deletion of messages. */
export { deleteMessages, readMessage, searchMessages } from '../utils/mailpit';
/** The origins of the central host and of a project's host. */
export { centralOriginFromEnv, tenantOrigin } from '../utils/runOrigin';
/** The service-role client of one project: its rows, its users and their grants, and the removal of both. */
export { SupabaseAdminClient } from '../utils/supabaseAdminClient';
/** The code an authenticator app shows for a factor's secret, for a session made without the page. */
export { totpCode } from '../utils/totp';
/** What {@link SupabaseAdminClient} is built from. */
export { supabaseSecretKey } from '../utils/supabaseSecretKey';
export { supabaseUrl } from '../utils/supabaseUrl';
/** Service-role access to every table and function, for what no project-scoped helper reaches. */
export { createServiceRoleClient } from '@openvaa/dev-seed';
