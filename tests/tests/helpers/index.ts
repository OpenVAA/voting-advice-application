/**
 * Barrel re-export for the `tests/tests/helpers/` layer.
 *
 * helpers/ vs utils/ boundary:
 *
 *   - `tests/tests/helpers/` (this directory) — thin generic Playwright wrappers with NO domain knowledge. Operate on raw Playwright types (`Page`, `Locator`) and the generic `SupabaseAdminClient`. Naming convention: `<concern>.ts`. Examples: settle, navigation, select.
 *     The one exception is `timeouts.ts`, the suite's timeout catalog, which also names the budgets of the Contestant App's and the Admin App's server-answer chains and of the pages with a video.
 *
 *   - `tests/tests/utils/` — domain-specific assemblers + catalogs.
 *     Examples: `voterNavigation.ts` (the full voter journey), `supabaseAdminClient.ts` (auth + email + bulk-write surfaces), `testIds.ts` (the project-wide testId catalog), `buildRoute.ts` (typed route builder).
 *
 * When in doubt, prefer `utils/`. Helpers earn their slot when ≥2 inline sites share the same Playwright-API shape AND the shape is generic enough to operate without domain knowledge.
 *
 * See `tests/tests/helpers/README.md` for the full design rationale.
 */

export type { CaptureNavigationBaseline } from './navigation';
export {
  clickAndRaceSettle,
  expectClientNavigation,
  expectLandedOn,
  followLinkInsideTheApp,
  readNavigationLandmarkText,
  settleAfterClientNavigation,
  waitForNavigationFocusReset
} from './navigation';
export { iterateSelectOptions } from './select';
export { settleNetworkIdle } from './settle';
export {
  ADMIN_LOGIN_REDIRECT_TIMEOUT,
  CONTESTANT_HOME_SHOWN_TIMEOUT,
  CONTESTANT_PAGE_SHOWN_TIMEOUT,
  IDENTITY_PROVIDER_ROUND_TRIP_TIMEOUT,
  PASSWORD_RESET_REDIRECT_TIMEOUT,
  PROFILE_SAVE_TIMEOUT,
  serverAnswersTimeout,
  SIGN_IN_REDIRECT_TIMEOUT,
  SIGN_IN_TO_TARGET_TIMEOUT,
  SIGN_OUT_TIMEOUT,
  TIMEOUTS,
  VIDEO_SHOWN_TIMEOUT
} from './timeouts';
