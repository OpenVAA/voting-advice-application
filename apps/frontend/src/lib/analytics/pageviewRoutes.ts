/**
 * The page routes that produce a pageview, each with the route parameters its pageview may carry.
 *
 * A page route added to the tree must be listed here before it ships; a unit test walks the route tree and fails until it is. Listing a route with no names sends its pageview with no parameter. A parameter that identifies an entity or a nomination, or that carries a free path, is never listed, and a listed parameter travels only when its value passes the validator beside it.
 */
import { match as isEntityTypePlural } from '#lib/routes/matchers/etPl.ts';
import { match as isEntityTypeSingular } from '#lib/routes/matchers/etSg.ts';
import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
import { CONTESTANT_PROT, ROUTE } from '#lib/routes/route.ts';
import { ID_PATTERN } from './constants';

/** A check on the value of one route parameter. */
export type ParamValidator = (value: string) => boolean;

/**
 * True when `value` has the form of an identifier.
 *
 * @param value - A route parameter value.
 * @returns Whether the value matches `ID_PATTERN`.
 */
function isId(value: string): boolean {
  return ID_PATTERN.test(value);
}

/** The allowlist of a route whose pageview carries no parameter. */
const NO_PARAMS: Readonly<Record<string, ParamValidator>> = Object.freeze({});

/** The allowlist of every contestant route below the selected entity: the entity type, never the entity id. */
const CONTESTANT_ENTITY_PARAMS: Readonly<Record<string, ParamValidator>> = Object.freeze({
  entityType: isServedEntityType
});

/**
 * Every page route of the three apps, mapped to the parameter names its pageview may carry, each with the validator its value must pass.
 *
 * A key is written with its `ROUTE` constant, or with the route-id constant of `#lib/routes/route` for the Contestant App's protected root, which `ROUTE` does not hold. The Admin App's `project` route param is listed on no route: the event carries the request's project already.
 */
export const PAGEVIEW_ROUTES: Readonly<Record<string, Readonly<Record<string, ParamValidator>>>> = Object.freeze({
  // Voter App
  [ROUTE.Home]: NO_PARAMS,
  [ROUTE.About]: NO_PARAMS,
  [ROUTE.Bookmarks]: NO_PARAMS,
  [ROUTE.BookmarksCompare]: NO_PARAMS,
  [ROUTE.Constituencies]: NO_PARAMS,
  [ROUTE.Elections]: NO_PARAMS,
  [ROUTE.Info]: NO_PARAMS,
  [ROUTE.Intro]: NO_PARAMS,
  [ROUTE.Nominations]: NO_PARAMS,
  [ROUTE.Privacy]: NO_PARAMS,
  [ROUTE.Questions]: NO_PARAMS,
  [ROUTE.Question]: Object.freeze({ questionId: isId }),
  [ROUTE.QuestionCategory]: Object.freeze({ categoryId: isId }),
  // The drawer's entity id is left out: it names the entity the voter opened.
  [ROUTE.ResultEntity]: Object.freeze({
    electionTab: isId,
    entityTab: isEntityTypePlural,
    entity: isEntityTypeSingular
  }),

  // Contestant App
  [CONTESTANT_PROT]: NO_PARAMS,
  // The rest parameter is left out: it can hold any one path segment, and the route only redirects.
  [ROUTE.ContestantAppEntityResolver]: NO_PARAMS,
  [ROUTE.ContestantAppEntityHome]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppNominations]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppNominationConstituencies]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppNominationDetails]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppNominationElections]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppPreview]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppProfile]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppQuestions]: CONTESTANT_ENTITY_PARAMS,
  [ROUTE.ContestantAppQuestion]: Object.freeze({ entityType: isServedEntityType, questionId: isId }),
  [ROUTE.ContestantAppSettings]: NO_PARAMS,
  [ROUTE.ContestantAppEmailSent]: NO_PARAMS,
  [ROUTE.ContestantAppForgotPassword]: NO_PARAMS,
  [ROUTE.ContestantAppHelp]: NO_PARAMS,
  [ROUTE.ContestantAppLogin]: NO_PARAMS,
  [ROUTE.ContestantAppLoginEmail]: NO_PARAMS,
  [ROUTE.ContestantAppResetPassword]: NO_PARAMS,
  [ROUTE.ContestantAppPrivacy]: NO_PARAMS,
  [ROUTE.ContestantAppRegister]: NO_PARAMS,
  [ROUTE.ContestantAppRegisterCodeEmail]: NO_PARAMS,
  [ROUTE.ContestantAppRegisterCodeSignIn]: NO_PARAMS,
  [ROUTE.ContestantAppIdentityProviderError]: NO_PARAMS,

  // Admin App
  [ROUTE.AdminAppHome]: NO_PARAMS,
  [ROUTE.AdminAppArgumentCondensation]: NO_PARAMS,
  [ROUTE.AdminAppContestants]: NO_PARAMS,
  [ROUTE.AdminAppContestantList]: Object.freeze({ entityType: isServedEntityType }),
  // The entity type only: the entity id names a contestant.
  [ROUTE.AdminAppContestant]: Object.freeze({ entityType: isServedEntityType }),
  [ROUTE.AdminAppContestantEdit]: Object.freeze({ entityType: isServedEntityType }),
  [ROUTE.AdminAppContestantNew]: Object.freeze({ entityType: isServedEntityType }),
  [ROUTE.AdminAppAlliances]: NO_PARAMS,
  [ROUTE.AdminAppAllianceNew]: NO_PARAMS,
  [ROUTE.AdminAppAlliance]: NO_PARAMS,
  [ROUTE.AdminAppFactions]: NO_PARAMS,
  [ROUTE.AdminAppFactionNew]: NO_PARAMS,
  [ROUTE.AdminAppFaction]: NO_PARAMS,
  [ROUTE.AdminAppPendingTasks]: NO_PARAMS,
  [ROUTE.AdminAppSupport]: NO_PARAMS,
  [ROUTE.AdminAppQuestions]: NO_PARAMS,
  [ROUTE.AdminAppQuestionNew]: NO_PARAMS,
  [ROUTE.AdminAppQuestion]: NO_PARAMS,
  [ROUTE.AdminAppQuestionCategoryNew]: NO_PARAMS,
  [ROUTE.AdminAppQuestionCategory]: NO_PARAMS,
  [ROUTE.AdminAppElections]: NO_PARAMS,
  [ROUTE.AdminAppElectionNew]: NO_PARAMS,
  [ROUTE.AdminAppElection]: NO_PARAMS,
  [ROUTE.AdminAppConstituencyGroups]: NO_PARAMS,
  [ROUTE.AdminAppConstituencyGroupNew]: NO_PARAMS,
  [ROUTE.AdminAppConstituencyGroup]: NO_PARAMS,
  [ROUTE.AdminAppConstituencies]: NO_PARAMS,
  [ROUTE.AdminAppConstituencyNew]: NO_PARAMS,
  [ROUTE.AdminAppConstituency]: NO_PARAMS,
  [ROUTE.AdminAppBranding]: NO_PARAMS,
  // A downstream page's name and the rest of its path are free text: neither is sent.
  [ROUTE.AdminAppExtension]: NO_PARAMS,
  [ROUTE.AdminAppGettingStarted]: NO_PARAMS,
  [ROUTE.AdminAppSetup]: NO_PARAMS,
  [ROUTE.AdminAppSettings]: NO_PARAMS,
  [ROUTE.AdminAppSettingsGroup]: NO_PARAMS,
  [ROUTE.AdminAppMailings]: NO_PARAMS,
  [ROUTE.AdminAppMailing]: NO_PARAMS,
  [ROUTE.AdminAppOfficialList]: NO_PARAMS,
  [ROUTE.AdminAppTexts]: NO_PARAMS,
  [ROUTE.AdminAppText]: NO_PARAMS,
  [ROUTE.AdminAppProjectFile]: NO_PARAMS,
  [ROUTE.AdminAppTryApps]: NO_PARAMS,
  [ROUTE.AdminAppJobs]: NO_PARAMS,
  [ROUTE.AdminAppQuestionInfoGeneration]: NO_PARAMS,
  [ROUTE.AdminAppLogin]: NO_PARAMS,
  [ROUTE.AdminAppStart]: NO_PARAMS,
  [ROUTE.AdminAppPrograms]: NO_PARAMS,
  [ROUTE.AdminAppSecondFactor]: NO_PARAMS,
  [ROUTE.AdminAppUserSettings]: NO_PARAMS,
  [ROUTE.AdminAppForgotPassword]: NO_PARAMS,
  [ROUTE.AdminAppEmailSent]: NO_PARAMS,
  [ROUTE.AdminAppResetPassword]: NO_PARAMS
});

/**
 * The page routes outside the three apps, which produce no pageview: the relay attributes every event to an app, and these belong to none.
 *
 * The confirm page a mailed link opens is one. The unit test that walks the route tree requires every page route to be either a key of {@link PAGEVIEW_ROUTES} or listed here, and no route to be both.
 */
export const PAGES_WITHOUT_PAGEVIEW: ReadonlyArray<string> = Object.freeze([ROUTE.AuthConfirm]);

/**
 * True when `routeId` is a page route that produces a pageview.
 *
 * Only the map's own keys count, so a name every object inherits, such as `constructor`, is not a route.
 *
 * @param routeId - A SvelteKit route id, e.g. `page.route.id`.
 * @returns `true` when the id is a key of `PAGEVIEW_ROUTES`.
 */
export function isPageviewRoute(routeId: string): boolean {
  return Object.hasOwn(PAGEVIEW_ROUTES, routeId);
}

/**
 * The route parameters a pageview of `routeId` may carry.
 *
 * Keeps only the names listed for the route whose value is a non-empty string that passes its validator. A failing value is dropped and the rest are kept, so a value typed into the address bar cannot travel as free text. It never throws.
 *
 * @param routeId - A SvelteKit route id, e.g. `page.route.id`.
 * @param params - The route parameters, e.g. `page.params`.
 * @returns A new object holding the allowed parameters; empty for a route that is not listed.
 */
export function allowedPageviewParams(
  routeId: string,
  params: Readonly<Record<string, string | undefined>>
): Record<string, string> {
  const kept: Record<string, string> = {};
  if (!isPageviewRoute(routeId)) return kept;
  for (const [name, isValid] of Object.entries(PAGEVIEW_ROUTES[routeId])) {
    const value = Object.hasOwn(params, name) ? params[name] : undefined;
    if (typeof value === 'string' && value !== '' && isValid(value)) kept[name] = value;
  }
  return kept;
}
