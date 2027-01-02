import { EXTENSION_ROUTE_SEGMENT } from '../../../extensionContract.js';
import { API_ROOT, UNIVERSAL_API_ROUTES } from '../api/base/universalApiRoutes';

/**
 * The SvelteKit route-group segment marking a route that sits behind an auth gate.
 *
 * This is the single definition of the pattern. `CONTESTANT_PROT` and `ADMIN_PROT` below are built from it, every `(protected)` route id in `ROUTE` is built from those two, and `isProtectedRoute` reads it — so the request hook, the route tree and the route map cannot drift into two agreeing strings.
 */
export const PROTECTED_GROUP = '(protected)';

/** Root route id of the Contestant App. */
export const CONTESTANT = '/contestant';
/** Route-id prefix of the Contestant App routes that require a signed-in candidate. */
export const CONTESTANT_PROT = `${CONTESTANT}/${PROTECTED_GROUP}`;
/**
 * Route-id prefix of every entity-level route of the Contestant App: the entity home and the pages below it, which show or edit one entity.
 *
 * The two param segments name the selected entity: `entityType`, admitted by the `servedEntityType` matcher, and `entityId`, admitted by the `uuid` matcher. A path whose segments fail either matcher matches no entity route.
 *
 * Every entity key of `ROUTE` is built from it, so the place of an entity in a route id is stated once.
 */
export const CONTESTANT_ENTITY = `${CONTESTANT_PROT}/[entityType=servedEntityType]/[entityId=uuid]`;
/**
 * Route-id prefix of the entity pages that open only while the entity has a nomination: the profile, the questions with each question's page, and the preview.
 *
 * The group adds no URL segment. Its server load leads an entity with no nomination to the entity's home, so the rule is stated once for every page below it. The entity's home and its nominations are outside the group.
 */
export const CONTESTANT_NOMINATED = `${CONTESTANT_ENTITY}/(nominated)`;
/**
 * Route-id prefix of the three steps of the nomination editor of the entity being edited: the election step, the constituency step and the details step.
 *
 * The group adds no URL segment, so the steps sit directly below the address of the entity's nominations. Its load decides whether the editor is served at all, so the rule is stated once for every step below it. The group is outside the pages that open only while the entity has a nomination, so an entity with none reaches the editor.
 */
export const CONTESTANT_NOMINATION_EDITOR = `${CONTESTANT_ENTITY}/nominations/(edit)`;
/**
 * The search param that carries the elections chosen in the nomination editor from one step to the next. It may be repeated.
 *
 * It is not a persistent search param: a step passes it on by name, so it is on no link that leaves the editor.
 */
export const NOMINATION_ELECTION_PARAM = 'nominationElectionId';
/**
 * The search param that carries the constituencies chosen in the nomination editor from one step to the next. It may be repeated, and like the election param it is not persistent.
 */
export const NOMINATION_CONSTITUENCY_PARAM = 'nominationConstituencyId';

/**
 * The search param that carries, for an entity that chooses several constituencies in one election, each chosen election and constituency as one value: the election's id and the constituency's id, joined by the editor's contest separator. It may be repeated, and like the editor's other two params it is not persistent.
 */
export const NOMINATION_CONTEST_PARAM = 'nominationContest';
/** Root route id of the Voter App. */
export const VOTER = '/(voters)';
/** Route-id prefix of the Voter App routes that require a selected election and constituency. */
export const VOTER_LOCATED = `${VOTER}/(located)`;
/** Root route id of the Admin App. */
export const ADMIN = '/admin';
/**
 * Route-id prefix of the Admin App routes that require the admin role.
 *
 * The optional `project` segment, admitted by the `uuid` matcher, names the project the Admin App serves on the central host. It is absent in `single` mode, where the project is the deployment's pinned one, so every URL there reads `/admin/<page>`.
 */
export const ADMIN_PROT = `${ADMIN}/[[project=uuid]]/${PROTECTED_GROUP}`;

/**
 * True when `routeId` names a route inside the Voter App.
 *
 * Takes a SvelteKit ROUTE ID, never a pathname, for the reasons given on `isContestantRoute`.
 *
 * @param routeId - A SvelteKit route id, e.g. `page.route.id`.
 * @returns `true` when the id is the Voter App root or sits below it.
 */
export function isVoterRoute(routeId: string): boolean {
  return routeId === VOTER || routeId.startsWith(`${VOTER}/`);
}

/**
 * True when `routeId` names a route inside the Contestant App.
 *
 * Takes a SvelteKit ROUTE ID, never a pathname. A route id carries no base path and no locale prefix, and its dynamic segments are placeholders rather than values, so this cannot be tripped by serving the app from a `/contestant/…` subpath, nor by a voter route whose params happen to contain the word (an entity id, a constituency slug).
 *
 * @param routeId - A SvelteKit route id, e.g. `event.route.id`.
 * @returns `true` when the id is the Contestant App root or sits below it.
 */
export function isContestantRoute(routeId: string): boolean {
  return routeId === CONTESTANT || routeId.startsWith(`${CONTESTANT}/`);
}

/**
 * True when `routeId` names an API endpoint rather than a page.
 *
 * Takes a SvelteKit ROUTE ID, never a pathname, for the reasons given on `isContestantRoute`.
 *
 * @param routeId - A SvelteKit route id, e.g. `event.route.id`.
 * @returns `true` when the id is the API root or sits below it.
 */
export function isApiRoute(routeId: string): boolean {
  return routeId === API_ROOT || routeId.startsWith(`${API_ROOT}/`);
}

/**
 * True when `routeId` names a route behind the `(protected)` route group.
 *
 * Splits on the path separator and compares whole segments. A substring test would also match a route id that merely CONTAINS the group name inside a larger segment, which is the privilege-escalation shape this predicate exists to rule out.
 *
 * @param routeId - A SvelteKit route id, e.g. `event.route.id`.
 * @returns `true` when any segment of the id is exactly the protected group.
 */
export function isProtectedRoute(routeId: string): boolean {
  return routeId.split('/').includes(PROTECTED_GROUP);
}

/**
 * Available routes and their ids.
 */
export const ROUTE = {
  // Voter App
  About: `${VOTER}/about`,
  Bookmarks: `${VOTER_LOCATED}/bookmarks`,
  BookmarksCompare: `${VOTER_LOCATED}/bookmarks/compare`,
  Elections: `${VOTER}/elections`,
  Constituencies: `${VOTER}/constituencies`,
  /** The Help route is currently redirected to About */
  Help: `${VOTER}/about`,
  Home: VOTER,
  Info: `${VOTER}/info`,
  Intro: `${VOTER}/intro`,
  Nominations: `${VOTER}/nominations`,
  Privacy: `${VOTER}/privacy`,
  Question: `${VOTER_LOCATED}/questions/[questionId]`,
  QuestionCategory: `${VOTER_LOCATED}/questions/category/[categoryId]`,
  Questions: `${VOTER_LOCATED}/questions`,
  // Results routes — 4-segment optional shape (see `src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]`).
  // Route params:
  //   - electionTab   (freeform)              — SELECTED election (singular) whose results are being rendered.
  //   - entityTab     (matcher etPl)          — `candidates` | `organizations` | `alliances` (list tab).
  //   - entity        (matcher etSg)          — `candidate`  | `organization`  | `alliance`  (drawer entity type).
  //   - id            (any)                   — entity id for the drawer.
  // Name-disjoint dissociation: `electionTab` (route key, SELECTED singular) and `electionId` (search key, AVAILABLE array; PERSISTENT_SEARCH_PARAMS member at `params.ts`) are literally different identifiers throughout the codebase — they never alias. `constituencyId` continues to travel as a persistent search param.
  ResultEntity: `${VOTER_LOCATED}/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]`,
  Results: `${VOTER_LOCATED}/results`,

  // Contestant App
  ContestantAppForgotPassword: `${CONTESTANT}/forgot-password`,
  ContestantAppHelp: `${CONTESTANT}/help`,
  /** The home of the entity being edited. `ContestantAppHome` is the app root, which carries no entity. */
  ContestantAppEntityHome: CONTESTANT_ENTITY,
  /** Any entity page asked for without an entity, such as `/contestant/profile`. Its load redirects to the same page under the user's entity, so no link is built from this key. */
  ContestantAppEntityResolver: `${CONTESTANT_PROT}/[...page=contestantEntityPage]`,
  ContestantAppHome: CONTESTANT,
  /** The nominations of the entity being edited. It is outside the pages that open only while the entity has a nomination, so an entity with none reaches it too. */
  ContestantAppNominations: `${CONTESTANT_ENTITY}/nominations`,
  /** The constituency step of the nomination editor. */
  ContestantAppNominationConstituencies: `${CONTESTANT_NOMINATION_EDITOR}/constituencies`,
  /** The details step of the nomination editor, where the nominations are written. */
  ContestantAppNominationDetails: `${CONTESTANT_NOMINATION_EDITOR}/details`,
  /** The election step of the nomination editor, which is also the editor's entry: its load forwards to the step that has something to choose. */
  ContestantAppNominationElections: `${CONTESTANT_NOMINATION_EDITOR}/elections`,
  ContestantAppPreview: `${CONTESTANT_NOMINATED}/preview`,
  ContestantAppPrivacy: `${CONTESTANT}/privacy`,
  ContestantAppProfile: `${CONTESTANT_NOMINATED}/profile`,
  ContestantAppQuestion: `${CONTESTANT_NOMINATED}/questions/[questionId]`,
  ContestantAppQuestions: `${CONTESTANT_NOMINATED}/questions`,
  /** The endpoint that starts the identity provider's flow. The registration screen posts the chosen entity type to it under the page's locale, which it asks the provider to show its screens in, and leaves for the address it answers. */
  ContestantAppIdentityProviderAuthorize: `${API_ROOT}/oidc/authorize`,
  /** The identity provider's callback, where a flow is completed after identification. In `single` mode the provider sends the browser here; in `host` mode the central callback does. */
  ContestantAppIdentityProviderCallback: `${API_ROOT}/oidc/callback`,
  /** The identity provider's one callback in `host` mode, on the central host: it checks the signed state and sends the browser on to the callback of the tenant host the flow started on. */
  ContestantAppIdentityProviderCentralCallback: `${API_ROOT}/oidc/central-callback`,
  ContestantAppLogin: `${CONTESTANT}/login`,
  /** The sign-in screen: the email and password form, and the request for a mailed sign-in link. */
  ContestantAppLoginEmail: `${CONTESTANT}/login/email`,
  /** The screen shown after a link was asked for by email. It renders only while the entry flow holds a link request, and leads a visitor who arrives with none to the login screen. */
  ContestantAppEmailSent: `${CONTESTANT}/email-sent`,
  /** The registration page, which lists the ways the project lets a visitor register. It is served only where at least one is listed, and leads to the login screen otherwise. */
  ContestantAppRegister: `${CONTESTANT}/register`,
  /** The screen that takes an email address for a registration code nobody has claimed. It renders only while the entry flow holds such a code, and leads a visitor who arrives with none to the registration page. */
  ContestantAppRegisterCodeEmail: `${CONTESTANT}/register/code/email`,
  /** The screen that signs in the holder of a registration code somebody has claimed, with that code and a password. It renders only while the entry flow holds such a code, and leads a visitor who arrives with none to the registration page. */
  ContestantAppRegisterCodeSignIn: `${CONTESTANT}/register/code/sign-in`,
  /** The screen an identification failure in the identity provider's flow lands on. It shows one of three classes, chosen by its `error` parameter, and nothing else of it. */
  ContestantAppIdentityProviderError: `${CONTESTANT}/register/identity-provider/error`,
  ContestantAppResetPassword: `${CONTESTANT}/password-reset`,
  /** The signed-in user's own settings page: the account's address and the password. It belongs to the user and not to an entity, so it sits directly below the protected root and is reached by a user with no entity, one or several alike. */
  ContestantAppSettings: `${CONTESTANT_PROT}/settings`,
  // The two auth endpoints sit under the generic API prefix because the contestant app and the admin app address the same handlers. Their keys carry no app name for the same reason.
  AuthCallback: `${API_ROOT}/auth/callback`,
  /** The confirm page a mailed link opens: it verifies the link only when its form is posted. It belongs to neither app, so it sits outside both and outside the API. */
  AuthConfirm: '/auth/confirm',
  /** Where an administrator enters the project's apps while the public may not open them: it asks for a sign-in on this host when there is none and leads to the Voter App. A preview link is this address followed by the link's secret. */
  AppPreview: '/preview',
  AuthLogout: UNIVERSAL_API_ROUTES.logout,
  /** Where the browser reports a second-factor code the auth service refused. */
  AuthSecondFactorRefused: UNIVERSAL_API_ROUTES.secondFactorRefused,

  // Admin App
  /** The Admin App's home, the protected root. Built on a page whose URL names a project it keeps that project; built with none it is `/admin`. */
  AdminAppHome: ADMIN_PROT,
  /** The export and import of the whole project as one file. */
  AdminAppProjectFile: `${ADMIN_PROT}/project-file`,
  /** Trying the apps before they are open: the way into both, and the test candidates and parties. */
  AdminAppTryApps: `${ADMIN_PROT}/try`,
  /** The steps from an empty project to an open one, with the setup's questions. */
  AdminAppGettingStarted: `${ADMIN_PROT}/getting-started`,
  /** The former address of the setup, which sends to the list of getting started. */
  AdminAppSetup: `${ADMIN_PROT}/setup`,
  /** The settings of the project and its apps, by group. */
  AdminAppSettings: `${ADMIN_PROT}/settings`,
  /** One group of settings, named by its id. */
  AdminAppSettingsGroup: `${ADMIN_PROT}/settings/[group]`,
  /** The mass mails: the list, newest first. */
  AdminAppMailings: `${ADMIN_PROT}/mailings`,
  /** One mass mail: its texts, preview and sending. */
  AdminAppMailing: `${ADMIN_PROT}/mailings/[id=uuid]`,
  /** The comparison of the project's nominations with an official list. */
  AdminAppOfficialList: `${ADMIN_PROT}/official-list`,
  /** The texts of the apps and their emails: the list, searched and filtered by the address bar's query, and their export and import. */
  AdminAppTexts: `${ADMIN_PROT}/texts`,
  /** One text, named by its message key. */
  AdminAppText: `${ADMIN_PROT}/texts/[textKey]`,
  AdminAppJobs: `${ADMIN_PROT}/jobs`,
  AdminAppQuestionInfoGeneration: `${ADMIN_PROT}/question-info`,
  AdminAppArgumentCondensation: `${ADMIN_PROT}/argument-condensation`,
  /** The address of the contestant lists before each type had its own: it redirects to the list its `tab` names, the candidates' without one. */
  AdminAppContestants: `${ADMIN_PROT}/contestants`,
  /** The candidates or the parties: their account states and nominations, searched and filtered by the address bar's query. */
  AdminAppContestantList: `${ADMIN_PROT}/contestants/[entityType=servedEntityType]`,
  /** One contestant's page: the entity's fields, its accounts, invitations and history, and the actions an administrator takes on them. */
  AdminAppContestant: `${ADMIN_PROT}/contestants/[entityType=servedEntityType]/[entityId=uuid]`,
  /** Every stored field, the image and the answers of one candidate or party. */
  AdminAppContestantEdit: `${ADMIN_PROT}/contestants/[entityType=servedEntityType]/[entityId=uuid]/edit`,
  /** A new candidate or party. */
  AdminAppContestantNew: `${ADMIN_PROT}/contestants/[entityType=servedEntityType]/new`,
  /** The alliances: the list, searched, sorted and paged by the address bar's query. */
  AdminAppAlliances: `${ADMIN_PROT}/alliances`,
  /** A new alliance. */
  AdminAppAllianceNew: `${ADMIN_PROT}/alliances/new`,
  /** One alliance. */
  AdminAppAlliance: `${ADMIN_PROT}/alliances/[id=uuid]`,
  /** The factions: the list, searched, sorted and paged by the address bar's query. */
  AdminAppFactions: `${ADMIN_PROT}/factions`,
  /** A new faction. */
  AdminAppFactionNew: `${ADMIN_PROT}/factions/new`,
  /** One faction. */
  AdminAppFaction: `${ADMIN_PROT}/factions/[id=uuid]`,
  /** The pending-tasks queue: requested parties and alliances, unconfirmed parties and nominations, and name changes that wait for an administrator, filtered, searched and paged by the address bar's query. */
  AdminAppPendingTasks: `${ADMIN_PROT}/pending-tasks`,
  /** The support queue: the project's support tickets, filtered, searched and paged by the address bar's query, and one ticket opened from it. */
  AdminAppSupport: `${ADMIN_PROT}/support`,
  /** The question list: the project's categories and questions, drafts included, with each question's answer counts, filtered by the address bar's query. */
  AdminAppQuestions: `${ADMIN_PROT}/questions`,
  /** A new question: its localized texts, type, choices, answer settings, category and scope. */
  AdminAppQuestionNew: `${ADMIN_PROT}/questions/new`,
  /** One question: its localized texts, type, choices, answer settings, category and scope. */
  AdminAppQuestion: `${ADMIN_PROT}/questions/[questionId=uuid]`,
  /** A new question category: its localized names and description, its type and its scope. */
  AdminAppQuestionCategoryNew: `${ADMIN_PROT}/questions/categories/new`,
  /** One question category: its localized names and description, its type and its scope. */
  AdminAppQuestionCategory: `${ADMIN_PROT}/questions/categories/[categoryId=uuid]`,
  /** The elections: the list, searched, sorted and paged by the address bar's query, and the export and import of the electoral structure. */
  AdminAppElections: `${ADMIN_PROT}/elections`,
  /** A new election. */
  AdminAppElectionNew: `${ADMIN_PROT}/elections/new`,
  /** One election. */
  AdminAppElection: `${ADMIN_PROT}/elections/[id=uuid]`,
  /** The constituency groups: the list, searched, sorted and paged by the address bar's query, and the export and import of the electoral structure. */
  AdminAppConstituencyGroups: `${ADMIN_PROT}/constituency-groups`,
  /** A new constituency group. */
  AdminAppConstituencyGroupNew: `${ADMIN_PROT}/constituency-groups/new`,
  /** One constituency group. */
  AdminAppConstituencyGroup: `${ADMIN_PROT}/constituency-groups/[id=uuid]`,
  /** The constituencies: the list, searched, sorted and paged by the address bar's query, and the export and import of the electoral structure. */
  AdminAppConstituencies: `${ADMIN_PROT}/constituencies`,
  /** A new constituency. */
  AdminAppConstituencyNew: `${ADMIN_PROT}/constituencies/new`,
  /** One constituency. */
  AdminAppConstituency: `${ADMIN_PROT}/constituencies/[id=uuid]`,
  /** The branding editor: the project's colours, font, logos, favicon and front page images. */
  AdminAppBranding: `${ADMIN_PROT}/branding`,
  /** The one dispatcher of a downstream's Admin pages: `extPage` names the page registered under the overlay's `admin/pages/`, `extRest` is the rest of the path, which the page reads itself. */
  AdminAppExtension: `${ADMIN_PROT}/${EXTENSION_ROUTE_SEGMENT}/[extPage=extPage]/[...extRest]`,
  /** The programs that may act for the signed-in administrator, and a program's request to be one of them. */
  AdminAppPrograms: `${ADMIN_PROT}/programs`,
  /** The signed-in administrator's own settings: the address, the password, the two-step sign-in and the deletion of the account. */
  AdminAppUserSettings: `${ADMIN_PROT}/your-settings`,
  /** The address the two-step sign-in had as a page of its own: redirects to the user's settings. */
  AdminAppSecondFactor: `${ADMIN_PROT}/second-factor`,
  AdminAppLogin: `${ADMIN}/login`,
  /** Where an administrator of an account that has no project creates the first one, on the central host. */
  AdminAppStart: `${ADMIN}/start`,
  AdminAppForgotPassword: `${ADMIN}/forgot-password`,
  AdminAppEmailSent: `${ADMIN}/email-sent`,
  AdminAppResetPassword: `${ADMIN}/password-reset`
} as const;

/**
 * Any allowed route.
 */
export type Route = keyof typeof ROUTE;

/**
 * A special id used to mark the question to start from before question ids are available
 */
export const FIRST_QUESTION_ID = '__first__';

/**
 * Route parameters automatically added to certain routes.
 */
export const DEFAULT_PARAMS: Partial<Record<Route, Record<string, string>>> = {
  AdminAppExtension: { extRest: '' },
  Question: { questionId: FIRST_QUESTION_ID }
};
