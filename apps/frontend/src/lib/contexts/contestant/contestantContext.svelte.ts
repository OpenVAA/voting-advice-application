import { log } from '@openvaa/app-shared';
import { DEFAULT_NOMINATION_SHAPE } from '@openvaa/data';
import { onMount } from 'svelte';
import { UNIVERSAL_API_ROUTES } from '#lib/api/base/universalApiRoutes.ts';
import { EntryFlowHolder } from '#lib/auth/entryFlow/index.ts';
import { heardLogoutAnnouncement, listenForLogoutAnnouncements } from '#lib/auth/logoutAnnouncement.ts';
import { takeBotCheckToken } from '#lib/botCheck/index.ts';
import { dataOrThrow } from '#lib/commands/contestant/dataOrThrow.ts';
import { createCommandCallers, serverTransport } from '#lib/commands/index.ts';
import {
  discardGuardedEdits,
  dropLinksOfPageLeft,
  leaveTo,
  leaveUnasked
} from '#lib/components/preventNavigation/navigationGuards.ts';
import { effectiveLocksOf, nominationEntryOfferedOf } from '#lib/contestant/nominations/index.ts';
import {
  hasNomination,
  requiredInfoQuestionsOf,
  taskStateOf,
  unansweredQuestionsOf
} from '#lib/contestant/tasks/index.ts';
import { CONTESTANT_ENTITY_DEPENDENCY } from '#lib/contestant/utils/entityDependency.ts';
import { entityDescriptorOf } from '#lib/contestant/utils/entityDescriptor.ts';
import { isNameEditable, isRequiredNameMissing } from '#lib/contestant/utils/nameRule.ts';
import { accountTransport } from '#lib/contestantFlow/accountHandlers.ts';
import { accountMethods } from '#lib/contestantFlow/accountMethods.ts';
import { intentOfRouteTarget } from '#lib/contestantFlow/address.ts';
import { ContestantFlow } from '#lib/contestantFlow/contestantFlow.svelte.ts';
import { localizeHref } from '#lib/i18n/routing.ts';
import { contestantHomeRoute } from '#lib/routes/index.ts';
import { invalidate } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { entityUserDataState } from './entityUserDataState.svelte';
import { getAppContext } from '../app';
import { getAuthContext } from '../auth';
import { defineContext } from '../utils/defineContext';
import { inheritContextMembers } from '../utils/inheritContextMembers';
import { prepareDataWriter } from '../utils/prepareDataWriter';
import { toQuestionBlocks } from '../utils/questionBlocks';
import { contestsOfNominations, rollUpQuestionCategories } from '../utils/questionRollup';
import type { EntityNames, EntityNotices } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { AnyQuestionVariant, Constituency, Election, NominationShape, QuestionCategory } from '@openvaa/data';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';
import type {
  DesiredNomination,
  DismissNoticeResult,
  EntityNomination,
  LocalizedEntityData,
  NominationContest,
  NominationParentOption,
  RequestNameChangeResult,
  SetEntityNominationsResult,
  UserEntity
} from '#lib/api/base/dataWriter.type.ts';
import type { EntryLinkRequest } from '#lib/auth/entryFlow/index.ts';
import type { ActAsState } from '#lib/auth/index.ts';
import type { ContestantAccountCommands } from '#lib/commands/contestant/account.ts';
import type { ContestantAppCommands } from '#lib/commands/contestant/contestantAppCommands.type.ts';
import type { ContestantMoveCommands } from '#lib/commands/contestant/moves.ts';
import type { TaskState, TaskStateInput } from '#lib/contestant/tasks/index.ts';
import type { ContestantLoginError } from '#lib/contestant/utils/loginError.ts';
import type { NameFieldValues } from '#lib/contestant/utils/nameRule.ts';
import type { RouteTarget } from '#lib/contestantFlow/address.ts';
import type { AppContext } from '../app';
import type { AuthContext } from '../auth';
import type { QuestionBlocks } from '../utils/questionBlocks';
import type { ContestantContext, TaskStateOverrides } from './contestantContext.type';

const context = defineContext<ContestantContext>('Contestant');

/**
 * What `entities` answers with when the page data holds no list. One frozen array, so the accessor keeps its identity from one page without a list to the next.
 */
const NO_ENTITIES: ReadonlyArray<UserEntity> = Object.freeze([]);

/**
 * The listed entity with the names the entity-level load read for it. The user-level list is read again only when the selected entity changes, and the entity's own data on every navigation inside it, so a name changed elsewhere reaches the user with the entity's data.
 * @param listed - The entity as the user-level list holds it.
 * @param read - The entity the entity-level load read, if any.
 * @returns `listed` itself when `read` is another entity or holds the same names, so the accessor keeps its identity; otherwise a copy of `listed` with the names of `read`.
 */
function withReadNames(listed: UserEntity, read: LocalizedEntityData | undefined): UserEntity {
  if (!read || read.id !== listed.id) return listed;
  if (listed.type === 'candidate' && read.type === 'candidate') {
    const { firstName, lastName } = read;
    const shortName = read.shortName ?? listed.shortName;
    if (firstName === listed.firstName && lastName === listed.lastName && shortName === listed.shortName) return listed;
    return { ...listed, firstName, lastName, shortName };
  }
  if (listed.type === 'organization' && read.type === 'organization') {
    const name = read.name ?? listed.name;
    const shortName = read.shortName ?? listed.shortName;
    if (name === listed.name && shortName === listed.shortName) return listed;
    return { ...listed, name, shortName };
  }
  return listed;
}

/**
 * The entity an administrator acts as, built from the entity-level read of it.
 * @param read - The entity the entity-level load read, if any.
 * @param params - The route's `entityType` and `entityId` params.
 * @returns The entity as the list of a user's entities would hold it, or `undefined` when `read` is absent or is not the entity the params name.
 */
function actAsEntityOf(
  read: LocalizedEntityData | undefined,
  { entityType, entityId }: { entityType?: string; entityId?: string }
): UserEntity | undefined {
  if (!read || read.type !== entityType || read.id !== entityId) return undefined;
  const base = {
    id: read.id,
    confirmed: read.confirmed,
    ...(read.shortName != null && { shortName: read.shortName }),
    ...(read.image != null && { image: read.image }),
    ...(read.color != null && { color: read.color })
  };
  return read.type === 'candidate'
    ? { ...base, type: 'candidate', firstName: read.firstName, lastName: read.lastName }
    : { ...base, type: 'organization', name: read.name };
}

/**
 * The contestant context (orchestrator) as a Svelte 5 CLASS (`ContestantContextProvider`).
 * Constructed via `new ContestantContextProvider()` inside `initContestantContext()`, at component-init time.
 *
 * ── Shape decision ──────────────────────────────────────────────────────────
 * NO consumer spreads `contestantContext` (`{ ...contestantContext }` / `...getContestantContext()` / `...userData` → zero hits). So its OWN members are exposed as plain PROTOTYPE GETTERS (the natural class shape) — contestantContext does NOT need the own-enumerable discipline. The own-enumerable concern applies ONLY to the INHERITED appContext + authContext members, which arrive already own-enumerable from the AppContextProvider + AuthContextProvider instances and are forwarded onto this instance rather than spread into it.
 *
 * ── logout override (LANDMINE) ───────────────────────────────────────────────
 * `logout` is declared on ContestantContext (the surface) and wraps the inherited authContext logout: it asks nothing, because its caller holds what the user answered; it signs out, lets a page's guard discard what it holds, navigates to the login page with the guards stood down, and resets. A reason it is given, such as `loggedOutAutomatically` at the end of a logout count, goes to the login page as its `errorMessage`, so the login screen says why; overlapping calls are one logout, with the first call's reason. A sign-out that fails does none of what follows it: the auth context's `logoutFailed`, forwarded here, turns true for the layout to show the message, the page and its edits stay, the promise rejects, and the next logout clears the flag when it starts. Because field initializers run BEFORE the constructor body, an arrow-FIELD `logout` would be CLOBBERED by `Object.assign(this, this.#authContext)`. So `logout` is exposed as a PROTOTYPE GETTER delegating to a private `#logout` arrow — prototype members are NOT own-enumerable, so `Object.assign` does NOT overwrite them.
 *
 * ── A sign-out the tab's client reports ──────────────────────────────────────
 * When the tab's client reports a sign-out made elsewhere and no logout of this context runs, the context lets a page's guard discard what it holds and resets, so the user's drafts are removed and none is stored again; a page that reads as signed in then goes to the login page as `logout` does, with the guards stood down. The login page carries `loggedOutElsewhere` as its `errorMessage`, so the login screen says the user was logged out in another tab or window, only when, at the client's `SIGNED_OUT` report, this document had heard another tab announce the `start` of its Log out with no `end` since, no more than `LOGOUT_IN_FLIGHT_CAP_MS` before, or its `end` no more than `LOGOUT_ANNOUNCEMENT_WINDOW_MS` before; any other such sign-out, such as one the auth client makes by itself when it finds the session gone or a refresh refused, goes to the login page with no reason. A sign-out this document makes while this context's `logout` runs changes nothing here: `logout` does what follows it. Any other sign-out this document makes, such as the Admin App's load signing out a user who is no administrator on a link from this app, resets, so the handles go before the drafts do and no edit stores them again.
 *
 * ── isAuthenticated ──────────────────────────────────────────────────────────
 * `isAuthenticated` is a PROTOTYPE GETTER that re-reads the auth context's live accessor on every access, and it is left out of the `Object.assign` of the auth members. A copied value would be the one read at construction, so a sign-in or a sign-out that keeps this context mounted would never reach a consumer.
 *
 * ── Destructure-trap contract ────────────────────────────────────────────────
 * This context is the canonical example of the destructure trap (CLAUDE.md Context Destructuring Rule; the push-based `$state` mirrors below are what keeps it from firing). Class prototype getters preserve the contract: reads via `ctx.X` re-invoke the getter in the tracking scope, so updates after data load propagate.
 *
 * ── User-level data beside the entity store ──────────────────────────────────
 * `user`, `entities`, `selectedEntity`, `homeRoute` and `nominations` are reactive accessors derived from `page.data` and `page.params`: who is signed in, what they may edit, which of those the route names, where "home" leads from the current page, and the nominations the entity-level load read for the entity on the page. `userData` holds the one entity being edited and stays a stable reference. The five follow the same contract: read `ctx.X`, never destructure.
 *
 * ── An administrator acting as the entity ────────────────────────────────────
 * `actAs` is the page data's `actAs`, which only the server load sets: the signed-in user edits the entity the route names under an administrator's grant. While it is set, `selectedEntity` is built from the entity-level read of that entity instead of the user's list, `entities` holds that one entity or none, and `answersLocked` and `nominationsLocked` are false whatever `access.contestantEditing` says, so every page, the store and the task state admit the administrator; the lock that holds for the entity's own users is `actAs.contestantLock`. The store, `getNominationParentOptions` and `getNotices` read the entity as the administrator, and `dismissNotice` refuses, since a notice is for the entity's own users to dismiss. The unsaved answers stay keyed by the signed-in user's id, so in act-as they are the administrator's own and never reach the entity's own users. `actAs` is a reactive accessor: read `ctx.actAs`, never destructure.
 *
 * ── The task state ───────────────────────────────────────────────────────────
 * `taskState` is the pure `taskStateOf` over one `$derived.by`, `#taskStateInput`, that reads its inputs in its own scope and hands over their values. `taskStateWith` asks `taskStateOf` the same input with the members a page's draft changes replaced, so a saving page states only what its draft changes. Whether the entity has a nomination comes from the page data, so it is right on the server and on the first frame; the counts come from the store and the question lists, and count only while the store holds the entity the route names.
 *
 * ── The entry flow ───────────────────────────────────────────────────────────
 * `entryFlow` is what the screens that lead to a mailed link keep between them: a registration code with the status its check answered, and the one link request the "email sent" screen can repeat. It is held by the private `EntryFlowHolder` `#entryFlow` of this instance, built with `#requestLink`, and nothing else. The server builds one context for each render, so a field of the instance is one visitor's alone, where a binding of the module would be every visitor's. It is written whole by the Commands `checkCode`, `askForLink` and `askForLinkAgain` and by `clearEntryFlow`, through the holder, cleared by `#reset` on logout, and gone when the tab reloads. `sendEntryLink` is the one way a screen asks for a link: it resolves alike for a request that succeeded, failed or never answered, and holds nothing of an answer, so no screen can show what the server did with an address. It passes on only a refusal over the per-caller limit, as its wait, which the server makes before it reads the address. `entryFlow` is a reactive accessor replaced whole on every write: read `ctx.entryFlow`, never destructure. The four functions and the writer forward beside them are stable.
 *
 * ── Field-init order ─────────────────────────────────────────────────────────
 * The stable refs / persisted handles / `$state` / `$derived` fields + the `#userData` composite are field initializers (run in declaration order BEFORE the constructor body). `#actAs` is declared above the two locks, which read it. `#userData` is declared AFTER `#answersLocked`, `#actAs` + `#locale` because its getter-thunks read them, and `#loadedEntityType` AFTER `#userData` because it reads the store. `#nominationEntryOffered` is declared below `#electionShapes`, `#taskStateInput` below it, the unanswered lists and the name flag it reads, and `#taskState` below `#taskStateInput`. The 3 `$effect` blocks, the two member forwards and two `onMount`s are installed in the CONSTRUCTOR — legal because contestantContext is constructed during component init, an effect context. One `onMount` subscribes to the sign-outs the tab's client reports and the other listens for the Log out announcements of the other tabs; each stops when the layout that built the context is destroyed.
 *
 * @internal — test seam — do not construct directly; requires effect context; use `initContestantContext()`. Calling `new ContestantContextProvider()` outside `initContestantContext()` bypasses the double-init guard and will throw `effect_orphan` outside a component `<script>` or `$effect.root`.
 * @throws When constructed outside a Svelte effect context (effect_orphan).
 */
export class ContestantContextProvider implements ContestantContext {
  ////////////////////////////////////////////////////////////
  // Inheritance from other Contexts + STABLE refs (field initializers — they run BEFORE the $derived/producer field initializers below in declaration order, so those can read them; the appContext + authContext members are reproduced via `Object.assign(this, this.#appContext)` + `Object.assign(this, this.#authContext)` in the constructor).
  ////////////////////////////////////////////////////////////

  #appContext = getAppContext();
  #authContext = getAuthContext();

  // getRoute is a rune-native `{ readonly current }` handle; read directly via `#getRoute.current(...)`. appSettings/dataRoot are BARE reactive accessors — read `this.#appContext.X` directly.
  // They are exposed here as private GETTERS (not value-captured fields): a field initializer would snapshot the bare value once at construction and lose reactivity; the getters re-invoke `this.#appContext.X` inside the tracking scope on every read.
  #getRoute = this.#appContext.getRoute;
  get #appSettings(): AppContext['appSettings'] {
    return this.#appContext.appSettings;
  }
  get #locale(): AppContext['locale'] {
    return this.#appContext.locale;
  }
  get #dataRoot(): AppContext['dataRoot'] {
    return this.#appContext.dataRoot;
  }
  // The private handle the logout override delegates to.
  #authLogout = this.#authContext.logout;

  ////////////////////////////////////////////////////////////////////
  // User data, authentication and the two locks
  ////////////////////////////////////////////////////////////////////

  // Set by the server load alone, while an administrator edits the entity the route names.
  #actAs = $derived<ActAsState | undefined>(page.data.actAs ?? undefined);

  // The locks as they hold for the signed-in user: an administrator acting as the entity is barred by neither.
  #locks = $derived(effectiveLocksOf(this.#appSettings, !!this.#actAs));

  #answersLocked = $derived(this.#locks.answersLocked);

  #nominationsLocked = $derived(this.#locks.nominationsLocked);

  // The user-level data, beside the store that holds the entity being edited. All four derive from `page`, so they need no push from a layout, are right on the server and on first paint, and are empty on pages outside the protected tree, whose page data holds neither key.
  #user = $derived(page.data.user ?? undefined);

  // In act-as the entity comes from the entity-level read, since the user's list does not hold it. Both `#entities` and `#selectedEntity` read this one derivation.
  #actAsEntity = $derived(this.#actAs ? actAsEntityOf(page.data.contestantUserData?.entity, page.params) : undefined);

  #entities = $derived.by<ReadonlyArray<UserEntity>>(() => {
    if (this.#actAs) return this.#actAsEntity ? [this.#actAsEntity] : NO_ENTITIES;
    return page.data.entities ?? NO_ENTITIES;
  });

  // The nominations the entity-level load read for the entity on the page. `undefined` on a page whose data holds no entity.
  #nominations = $derived<ReadonlyArray<EntityNomination> | undefined>(page.data.contestantUserData?.nominations);

  // Type and id are matched together: the entity tables have independent primary keys, so one id can name an entity of each type. The names are the entity-level load's, which reruns on a move to another section of the entity, where the user-level list does not.
  #selectedEntity = $derived.by(() => {
    if (this.#actAs) return this.#actAsEntity;
    // Both are `undefined` on a route that carries neither.
    const { entityType, entityId } = page.params;
    if (!entityType || !entityId) return undefined;
    const listed = this.#entities.find((entity) => entity.type === entityType && entity.id === entityId);
    return listed && withReadNames(listed, page.data.contestantUserData?.entity);
  });

  // Follows the route params alone, not `selectedEntity`: a URL that names an entity keeps its own home link whether or not the list holds that entity.
  #homeRoute = $derived(this.#getRoute.current(contestantHomeRoute(page.params)));

  // The ids of the questions the entity load last served, which a reload replaces. The data root keeps every question it was once given, so it still holds one made a draft since; the store and the question lists both keep to this set. A served list with no question gives an empty set, so nothing is kept; `undefined`, which keeps every question, only when the page holds no question data and the data root holds no question.
  #servedQuestionIds = $derived.by<ReadonlySet<Id> | undefined>(() => {
    const served = page.data.questionData as DPDataType['questions'] | Error | undefined;
    if (served && !(served instanceof Error)) return new Set(served.questions.map(({ id }) => id));
    const questions = this.#dataRoot.questions;
    return questions.length > 0 ? new Set(questions.map(({ id }) => id)) : undefined;
  });

  // The Commands by name. The context's own methods call them, most with the entity the route names. The address is built at the call, in the page's locale.
  #serverTransport = serverTransport((command) =>
    localizeHref(resolve(UNIVERSAL_API_ROUTES.contestantAppCommand, { command }))
  );
  #commands = createCommandCallers<ContestantAppCommands>(this.#serverTransport);

  // The Commands on the session and the account, which run in the browser. The thunks are lazy: what they read is declared below.
  #accountTransport = accountTransport(() => ({
    auth: this.#authContext,
    entryFlow: this.#entryFlow,
    writer: prepareDataWriter,
    addressOf: (route) => this.#getRoute.current(route),
    logout: (reason) => this.#logout(reason)
  }));
  #accountMethods = accountMethods(createCommandCallers<ContestantAccountCommands>(this.#accountTransport));

  // userData composite producer — declared AFTER #answersLocked + #locale because the getter-thunks read them. The thunks are lazy, so this is safe.
  #userData = entityUserDataState({
    answersLocked: () => this.#answersLocked,
    commands: this.#commands,
    dataWriter: prepareDataWriter,
    locale: () => this.#locale,
    questionIds: () => this.#servedQuestionIds,
    reloadQuestions: () => invalidate(CONTESTANT_ENTITY_DEPENDENCY)
  });

  // The type of the entity the store holds, which is the scope of the questions that entity is asked. `undefined` while the store holds none.
  #loadedEntityType = $derived(this.#userData.savedEntityData?.type);

  // What the entry flow holds between its screens: a checked registration code, the one link request that can be repeated, both, or nothing. A field of the instance, because the server builds one context for each render and a binding of the module would be shared by every visitor it renders for. Replaced whole on every write, and written to no storage, cookie, URL or history state.
  #entryFlow = new EntryFlowHolder(
    (request, botCheckToken) => this.#requestLink(request, botCheckToken),
    takeBotCheckToken
  );

  ////////////////////////////////////////////////////////////////////
  // Properties matching those in the VoterContext
  ////////////////////////////////////////////////////////////////////

  #electionsSelectable = $derived(this.#dataRoot.elections?.length !== 1);

  #constituenciesSelectable = $derived(this.#dataRoot.elections?.some((e) => !e.singleConstituency));

  // The selected elections and constituencies, and the question lists below them, are `$state` mirrors written by one `$effect`, so a consumer that reads `ctx.X` sees every update (the Context Destructuring Rule of CLAUDE.md).
  #selectedElections = $state<Array<Election>>([]);
  #selectedConstituencies = $state<Array<Constituency>>([]);
  // Whether the entity has nominations and the data root holds elections, but none of the nominations names one of them: the entity is then asked no question, as the server's gates read it, and is not left waiting for lists that never come.
  #nominationsNameNoElection = $state(false);

  /**
   * All applicable, non-empty question categories to be used as a base for the other stores.
   * Written by a single push-based `$effect` rather than a pull-chain of helper-store derivations. Consumers read them through the context getters.
   */
  #infoQuestionCategories = $state<Array<QuestionCategory>>([]);
  #opinionQuestionCategories = $state<Array<QuestionCategory>>([]);
  #infoQuestions = $state<Array<AnyQuestionVariant>>([]);
  #opinionQuestions = $state<Array<AnyQuestionVariant>>([]);
  #questionBlocks = $state<QuestionBlocks>(toQuestionBlocks([]));

  // Written by the effect that writes the question lists, in the same run, so the two never disagree in what a consumer reads.
  #questionsReady = $state(false);

  ////////////////////////////////////////////////////////////////////
  // Other properties specific to ContestantContext
  ////////////////////////////////////////////////////////////////////

  #requiredInfoQuestions = $derived(requiredInfoQuestionsOf(this.#infoQuestions));

  // With no entity in the store there is no answers object, and every question counts as unanswered.
  #unansweredRequiredInfoQuestions = $derived(
    unansweredQuestionsOf(this.#requiredInfoQuestions, this.#userData.savedEntityData?.answers, this.#locale)
  );

  #unansweredOpinionQuestions = $derived(
    unansweredQuestionsOf(this.#opinionQuestions, this.#userData.savedEntityData?.answers, this.#locale)
  );

  // A required name field counts only while the user can still fill it: a locked name with nothing in it is not theirs to complete, and an administrator acting as the entity edits its names in the Admin App.
  #requiredNameMissing = $derived.by(() => {
    if (!isNameEditable(this.#selectedEntity, this.#answersLocked, !!this.#actAs)) return false;
    const entityType = this.#loadedEntityType;
    const saved = this.#userData.savedEntityData;
    if (!entityType || !saved) return false;
    const savedNames: NameFieldValues = { text: saved, byLocale: this.#userData.savedLocalizedNames ?? {} };
    return entityDescriptorOf(entityType).identityFields.some((field) => isRequiredNameMissing(field, savedNames));
  });

  // The elections of the root load, from which the nomination editor's guard decides too: read from the page data, which holds them from the first render, server-side included.
  #electionShapes = $derived.by(() => {
    const electionData: unknown = page.data.electionData;
    if (!Array.isArray(electionData)) return [];
    return electionData.map((election: { nominationShape?: NominationShape | null }) => ({
      nominationShape: election.nominationShape ?? DEFAULT_NOMINATION_SHAPE
    }));
  });

  // Whether the nomination editor lets the selected entity in, by the two locks, the elections' nomination shapes and the entity's type.
  #nominationEntryOffered = $derived.by(() => {
    const selected = this.#selectedEntity;
    return (
      !!selected &&
      nominationEntryOfferedOf({
        locks: { nominationsLocked: this.#nominationsLocked, answersLocked: this.#answersLocked },
        elections: this.#electionShapes,
        entityType: selected.type
      })
    );
  });

  // Every input of the task state is read here, in this derived's own scope, and handed over as a value.
  #taskStateInput = $derived.by((): TaskStateInput => {
    const selected = this.#selectedEntity;
    const nominations = this.#nominations;
    // The page data's entity is compared with the one the route names, so one entity's nominations are never taken for another's.
    const listedOnPage = page.data.contestantUserData?.entity;
    const entityKnown =
      !!selected && !!nominations && listedOnPage?.type === selected.type && listedOnPage?.id === selected.id;
    // The counts below are those of the entity in the store, which is the route's entity only once the store was given its data.
    const saved = this.#userData.savedEntityData;
    const storeHoldsSelected = !!selected && !!saved && saved.type === selected.type && saved.id === selected.id;
    const unansweredOpinionQuestions = this.#unansweredOpinionQuestions;
    return {
      entityKnown,
      hasNomination: hasNomination(nominations),
      nominationEntryOffered: this.#nominationEntryOffered,
      questionsReady: this.#questionsReady && storeHoldsSelected,
      unansweredRequiredInfoCount: this.#unansweredRequiredInfoQuestions.length,
      requiredNameMissing: this.#requiredNameMissing,
      opinionCount: this.#opinionQuestions.length,
      unansweredOpinionCount: unansweredOpinionQuestions.length,
      firstUnansweredOpinionId: unansweredOpinionQuestions[0]?.id
    };
  });

  #taskState = $derived(taskStateOf(this.#taskStateInput));

  // Reads `appSettings`, `entryFlow` and `taskState` through this instance's accessors, inside its own tracking scopes.
  #flow = new ContestantFlow(this, { account: this.#accountTransport, stored: this.#serverTransport });

  ////////////////////////////////////////////////////////////
  // Inherited appContext members (declared for `implements ContestantContext`; INSTALLED via `Object.assign(this, this.#appContext)` in the constructor from the own-enumerable AppContextProvider instance). Definite-assignment `!`.
  ////////////////////////////////////////////////////////////

  readonly appType!: AppContext['appType'];
  readonly appSettings!: AppContext['appSettings'];
  readonly appCustomization!: AppContext['appCustomization'];
  readonly openFeedbackModal!: AppContext['openFeedbackModal'];
  readonly openSupportModal!: AppContext['openSupportModal'];
  readonly locale!: AppContext['locale'];
  readonly locales!: AppContext['locales'];
  readonly getRoute!: AppContext['getRoute'];
  readonly surveyLink!: AppContext['surveyLink'];
  readonly research!: AppContext['research'];
  readonly applyResearchParams!: AppContext['applyResearchParams'];
  readonly userPreferences!: AppContext['userPreferences'];
  readonly t!: AppContext['t'];
  readonly translate!: AppContext['translate'];
  readonly dataRoot!: AppContext['dataRoot'];
  readonly setDataRoot!: AppContext['setDataRoot'];
  readonly startPageview!: AppContext['startPageview'];
  readonly track!: AppContext['track'];
  readonly submitAllEvents!: AppContext['submitAllEvents'];
  readonly resetAllEvents!: AppContext['resetAllEvents'];
  readonly setPageVisible!: AppContext['setPageVisible'];
  readonly analyticsPolicy!: AppContext['analyticsPolicy'];
  readonly appCommands!: AppContext['appCommands'];
  readonly sendFeedback!: AppContext['sendFeedback'];
  readonly fileSupportTicket!: AppContext['fileSupportTicket'];
  readonly setDataConsent!: AppContext['setDataConsent'];
  readonly setFeedbackStatus!: AppContext['setFeedbackStatus'];
  readonly setSurveyStatus!: AppContext['setSurveyStatus'];
  readonly startFeedbackPopupCountdown!: AppContext['startFeedbackPopupCountdown'];
  readonly startSurveyPopupCountdown!: AppContext['startSurveyPopupCountdown'];
  readonly popupQueue!: AppContext['popupQueue'];

  ////////////////////////////////////////////////////////////
  // Inherited authContext members (declared for `implements ContestantContext`; INSTALLED via `Object.assign(this, this.#authContext)` in the constructor from the own-enumerable AuthContextProvider instance). `logout`, `isAuthenticated` and `logoutFailed` are NOT declared here — contestantContext exposes each through a prototype getter (below).
  ////////////////////////////////////////////////////////////

  readonly removeSecondFactor!: AuthContext['removeSecondFactor'];
  readonly clearLogoutFailure!: AuthContext['clearLogoutFailure'];

  ////////////////////////////////////////////////////////////
  // Methods that act on the session and the account (installed in the constructor from `#accountMethods`). `logout` is a prototype getter (below).
  ////////////////////////////////////////////////////////////

  readonly signIn!: ContestantContext['signIn'];
  readonly signInWithCode!: ContestantContext['signInWithCode'];
  readonly checkInvitationCode!: ContestantContext['checkInvitationCode'];
  readonly sendEntryLink!: ContestantContext['sendEntryLink'];
  readonly resendEntryLink!: ContestantContext['resendEntryLink'];
  readonly setPassword!: ContestantContext['setPassword'];
  readonly registerIdentityProviderAccount!: ContestantContext['registerIdentityProviderAccount'];
  readonly enrollSecondFactor!: ContestantContext['enrollSecondFactor'];
  readonly verifySecondFactor!: ContestantContext['verifySecondFactor'];
  readonly deleteAccount!: ContestantContext['deleteAccount'];

  constructor() {
    ////////////////////////////////////////////////////////////
    // Inheritance from other Contexts
    ////////////////////////////////////////////////////////////
    //
    // Forward appContext + authContext INSTEAD of spreading them: both sources are own-enumerable class instances (AppContextProvider + AuthContextProvider), so every member can be copied onto this instance. (The stable refs, persisted handles, $state, $derived, and #userData are field initializers above, which run in declaration order BEFORE this constructor body.)
    //
    // LANDMINE: `logout` is overridden by a getter-ONLY prototype accessor (no setter — see the `get logout()` block below). Under SSR the server renderer executes in strict-mode ESM, where `Object.assign` ATTEMPTING to write the authContext's own-enumerable `logout` arrow onto a getter-only accessor throws `TypeError: Cannot set property logout ... which has only a getter`. "A prototype getter is not clobbered" is only half the story: the getter survives, but the WRITE itself throws. So we copy every authContext member EXCEPT `logout`; the inherited logout is already captured in `#authLogout` and wrapped by the prototype getter.

    // Use inheritContextMembers (NOT Object.assign) so the bare reactive accessors (appSettings / dataRoot) are forwarded as LIVE accessors; Object.assign would snapshot and freeze their reactivity for consumers.
    inheritContextMembers(this, this.#appContext);
    // `isAuthenticated` and `logoutFailed` are left out as well: copying either would freeze the value read at construction, so a change that keeps this context mounted would never reach a consumer. Each is forwarded live by a prototype getter below, and assigning to that getter-only accessor here would throw as `logout` does.
    const {
      logout: _inheritedLogout,
      isAuthenticated: _inheritedIsAuthenticated,
      logoutFailed: _inheritedLogoutFailed,
      ...authContextRest
    } = this.#authContext;
    Object.assign(this, authContextRest);
    // The account's methods call its Commands, and take the place of the auth context's own.
    const { logout: _logout, ...accountMethodsRest } = this.#accountMethods;
    Object.assign(this, accountMethodsRest);

    ////////////////////////////////////////////////////////////////////
    // Elections and Constituencies push-based $state mirrors
    ////////////////////////////////////////////////////////////////////

    // A nomination that names an election or a constituency the data root does not hold is logged and skipped, so that it costs the entity none of the others.
    $effect(() => {
      const dr = this.#dataRoot;
      const current = this.#userData.current;
      if (!current || !dr.elections?.length) {
        this.#selectedElections = [];
        this.#nominationsNameNoElection = false;
        return;
      }
      const { elections } = contestsOfNominations({ dataRoot: dr, nominations: current.nominations });
      this.#selectedElections = elections;
      this.#nominationsNameNoElection = current.nominations.length > 0 && elections.length === 0;
    });

    $effect(() => {
      const dr = this.#dataRoot;
      const current = this.#userData.current;
      if (!current || !dr.constituencies?.length) {
        this.#selectedConstituencies = [];
        return;
      }
      this.#selectedConstituencies = contestsOfNominations({
        dataRoot: dr,
        nominations: current.nominations
      }).constituencies;
    });

    $effect(() => {
      const dr = this.#dataRoot;
      const elections = this.#selectedElections;
      const constituencies = this.#selectedConstituencies;
      const entityType = this.#loadedEntityType;
      const served = this.#servedQuestionIds;
      // The lists and the fact that they were rolled up are written together in every run, on every path.
      if (!entityType) {
        this.#writeNoQuestions();
        return;
      }
      // An entity with no selected election is asked no question, whatever the data root holds: a category with no election filter would otherwise apply to it. Where its nominations name no election the data root holds, that is the entity's answer and the lists are ready; otherwise they are not loaded yet.
      if (elections.length === 0) {
        this.#writeNoQuestions(this.#nominationsNameNoElection);
        return;
      }
      const targets = { elections, constituencies, entityType };
      function isServed(question: AnyQuestionVariant): boolean {
        return !served || served.has(question.id);
      }
      function servedQuestionsOf(category: QuestionCategory): Array<AnyQuestionVariant> {
        return category.getApplicableQuestions(targets).filter(isServed);
      }
      // `dr` was read above, inside this effect's tracking scope, and is handed to the shared rollup BY VALUE — never as a `$derived` alias and never as a thunk. See `../utils/questionRollup` for why either shape goes stale on cold entry.
      const {
        infoCategories,
        opinionCategories,
        infoQuestions: nextInfoQuestions,
        opinionQuestions: nextOpinionQuestions
      } = rollUpQuestionCategories({ dataRoot: dr, elections, constituencies, entityType, questionFilter: isServed });
      const nextInfoCats = infoCategories.filter((c) => servedQuestionsOf(c).length > 0);
      // The contestant app builds its blocks from every opinion category, the voter app from a filtered and reordered subset, so each chooses its own blocks and both wrap them with `toQuestionBlocks`.
      const nextOpinionCats: Array<QuestionCategory> = [];
      const nextBlocks: Array<Array<AnyQuestionVariant>> = [];
      for (const category of opinionCategories) {
        const block = servedQuestionsOf(category);
        if (block.length === 0) continue;
        nextOpinionCats.push(category);
        nextBlocks.push(block);
      }

      this.#infoQuestionCategories = nextInfoCats;
      this.#opinionQuestionCategories = nextOpinionCats;
      this.#infoQuestions = nextInfoQuestions;
      this.#opinionQuestions = nextOpinionQuestions;
      this.#questionBlocks = toQuestionBlocks(nextBlocks);
      this.#questionsReady = true;
    });

    ////////////////////////////////////////////////////////////////////
    // The sign-outs the tab's client reports
    ////////////////////////////////////////////////////////////////////

    onMount(() =>
      prepareDataWriter().onSignOut((origin) => {
        if (origin === 'elsewhere') this.#followSignOutElsewhere();
        else if (!this.#loggingOut) this.#reset();
      })
    );
    onMount(listenForLogoutAnnouncements);
    dropLinksOfPageLeft();
  }

  /**
   * Write empty question lists and blocks.
   * @param ready - Whether the empty lists are the entity's answer, rather than lists that are not loaded yet.
   */
  #writeNoQuestions(ready = false): void {
    this.#infoQuestionCategories = [];
    this.#opinionQuestionCategories = [];
    this.#infoQuestions = [];
    this.#opinionQuestions = [];
    this.#questionBlocks = toQuestionBlocks([]);
    this.#questionsReady = ready;
  }

  ////////////////////////////////////////////////////////////////////
  // Wrappers for DataWriter methods (arrow fields — survive detach) NB. These automatically handle authentication See also userData which handles other methods
  ////////////////////////////////////////////////////////////////////

  ////////////////////////////////////////////////////////////////////
  // The entry flow, which the account Commands write through the holder `#entryFlow`; see the class JSDoc.
  ////////////////////////////////////////////////////////////////////

  clearEntryFlow = (): void => this.#entryFlow.clear();

  /**
   * Make the writer call a link request's origin decides, in the locale the context has at the call: a password-recovery link for the forgot-password page, a sign-in link for every other origin. A request with neither an address nor a code has nothing to ask with and calls nothing.
   *
   * It is `async` so that a writer that throws at the call answers with a rejected promise, which the bounded wait takes as it takes any other outcome.
   */
  #requestLink = async (request: EntryLinkRequest, botCheckToken: string | undefined): Promise<unknown> => {
    const locale = this.#locale;
    const { origin, email, code } = request;
    if (origin === 'forgotPassword') {
      if (email === undefined) return undefined;
      return prepareDataWriter().requestPasswordRecovery({ email, locale, botCheckToken });
    }
    if (email !== undefined) return prepareDataWriter().requestSignInLink({ email, code, locale, botCheckToken });
    if (code !== undefined) return prepareDataWriter().requestSignInLink({ code, locale, botCheckToken });
    return undefined;
  };

  // Rejects when the write fails and neither catches nor logs: the caller is what shows the failure to the user.
  acceptTermsOfUse = (): Promise<DataApiActionResult> => dataOrThrow(this.#commands.acceptTermsOfUse({}));

  // The two calls on the nominations of the entity the route names. Each reads the selected entity when it is called, and neither catches nor logs: the caller is what shows a failure to the user.
  setEntityNominations = async (
    nominations: ReadonlyArray<DesiredNomination>,
    readFrom: ReadonlyArray<EntityNomination>
  ): Promise<SetEntityNominationsResult> => {
    const target = this.#selectedEntityTarget();
    return dataOrThrow(
      this.#commands.setEntityNominations({ target, nominations: [...nominations], readFrom: [...readFrom] })
    );
  };

  getNominationParentOptions = async (
    contests: ReadonlyArray<NominationContest>
  ): Promise<Array<NominationParentOption> | undefined> => {
    const target = this.#selectedEntityTarget();
    return prepareDataWriter().getNominationParentOptions({ target, contests, locale: this.#locale });
  };

  // The name request and the notices of the entity the route names. Each reads the selected entity when it is called, synchronously, so a tracking scope that calls it reads again when the entity changes.
  requestNameChange = async (names: EntityNames): Promise<RequestNameChangeResult> => {
    const target = this.#selectedEntityTarget();
    return dataOrThrow(this.#commands.requestNameChange({ ...target, names }));
  };

  getNotices = async (): Promise<EntityNotices | undefined> => {
    const selected = this.#selectedEntity;
    if (!selected) return undefined;
    return prepareDataWriter().getNotices({ type: selected.type, id: selected.id });
  };

  dismissNotice = async (id: Id): Promise<DismissNoticeResult> => {
    if (this.#actAs) return { type: 'failure' };
    return dataOrThrow(this.#commands.dismissNotice({ id }));
  };

  /**
   * The entity the route names, as the target of a writer call.
   * @throws When the route names no entity the user is listed with.
   */
  #selectedEntityTarget = (): { type: UserEntity['type']; id: Id } => {
    const selected = this.#selectedEntity;
    if (!selected) throw new Error('The route names no entity the user is listed with');
    return { type: selected.type, id: selected.id };
  };

  ////////////////////////////////////////////////////////////////////
  // logout override (LANDMINE — see class JSDoc). `logout` wraps the inherited authContext logout: the sign-out, the discard, the navigation and #reset. It is a PROTOTYPE GETTER over the method that calls the Command `logOut`, whose handler runs the private `#logout` arrow: prototype members are NOT own-enumerable, so `Object.assign(this, this.#authContext)` does NOT overwrite it (whereas an arrow FIELD `logout` WOULD be clobbered, because field initializers run BEFORE the constructor body).
  ////////////////////////////////////////////////////////////////////

  get logout() {
    return this.#accountMethods.logout;
  }
  #logout = (reason?: ContestantLoginError): Promise<void> =>
    (this.#loggingOut ??= this.#runLogout(reason).finally(() => {
      this.#loggingOut = undefined;
    }));
  // The logout that is running. Overlapping calls are one logout, which carries the first call's reason.
  #loggingOut: Promise<void> | undefined;

  #runLogout = async (reason?: ContestantLoginError): Promise<void> => {
    const loginRoute = this.#loginRoute(reason);
    const addressBefore = page.url.href;
    await this.#authLogout();
    this.#discardGuardedEdits();
    await this.#leaveToLogin(loginRoute, addressBefore);
    this.#reset();
  };

  // The sign-out this document did not start that this context is following. Overlapping `SIGNED_OUT` reports are one.
  #followingSignOut: Promise<void> | undefined;

  #followSignOutElsewhere = (): Promise<void> | undefined => {
    if (this.#loggingOut) return;
    return (this.#followingSignOut ??= this.#runFollowSignOut().finally(() => {
      this.#followingSignOut = undefined;
    }));
  };

  #runFollowSignOut = async (): Promise<void> => {
    const loginRoute = this.#loginRoute(heardLogoutAnnouncement() ? 'loggedOutElsewhere' : undefined);
    const addressBefore = page.url.href;
    this.#discardGuardedEdits();
    this.#reset();
    if (!this.isAuthenticated) return;
    await this.#leaveToLogin(loginRoute, addressBefore);
  };

  /**
   * The login page's address, with the reason the login screen is to show as its `errorMessage` when there is one.
   * @param reason - Why the session ended, if the login screen is to say so.
   */
  #loginRoute = (reason?: ContestantLoginError): string =>
    this.#getRoute.current({ route: 'ContestantAppLogin', ...(reason ? { errorMessage: reason } : {}) });

  /**
   * Let a page's guard discard what it holds, because the session that held it has ended. A guard that throws is logged, and the rest goes on.
   */
  #discardGuardedEdits = (): void => {
    try {
      discardGuardedEdits();
    } catch (e) {
      log.error(`Error discarding unsaved edits on logout: ${(e as Error)?.message}`);
    }
  };

  /**
   * Go to the login page after the session has ended, with the guards stood down. The browser always gets there: a navigation that did not bring it there, because it moved nothing or another overtook it, or that rejected, is followed by the reset and a full load of the login page. The reset comes first because the drafts must go before the document does, and nothing after the full load runs.
   * @param loginRoute - The login page's address.
   * @param addressBefore - The address the page stood at when the session ended.
   */
  #leaveToLogin = (loginRoute: string, addressBefore: string): Promise<void> =>
    leaveUnasked(() => leaveTo(loginRoute, addressBefore, this.#reset));

  /**
   * Utility for resetting all data. Note that `isAuthenticated` is not reset, because it's derived from `page.data.session`
   */
  #reset = (): void => {
    this.#userData.reset();
    this.#entryFlow.clear();
  };

  ////////////////////////////////////////////////////////////
  // Surface members (prototype get/set accessors — spread-safe). Reads via `ctx.X` re-invoke the getter in the tracking scope (destructure-trap contract).
  ////////////////////////////////////////////////////////////

  get actAs() {
    return this.#actAs;
  }
  get answersLocked() {
    return this.#answersLocked;
  }
  get nominationsLocked() {
    return this.#nominationsLocked;
  }
  get nominationEntryOffered() {
    return this.#nominationEntryOffered;
  }
  // Re-reads the auth context's live accessor on every access, so the read stays reactive.
  get isAuthenticated() {
    return this.#authContext.isAuthenticated;
  }
  get constituenciesSelectable() {
    return this.#constituenciesSelectable;
  }
  get selectedConstituencies() {
    return this.#selectedConstituencies;
  }
  get selectedElections() {
    return this.#selectedElections;
  }
  get electionsSelectable() {
    return this.#electionsSelectable;
  }
  get infoQuestionCategories() {
    return this.#infoQuestionCategories;
  }
  get infoQuestions() {
    return this.#infoQuestions;
  }
  // No setter: the flow is written through `checkInvitationCode`, `sendEntryLink`, `resendEntryLink` and `clearEntryFlow` alone.
  get entryFlow() {
    return this.#entryFlow.flow;
  }
  // Re-reads the auth context's live accessor on every access, so the read stays reactive. No setter: the flag is written by the auth context's logout and `clearLogoutFailure` alone.
  get logoutFailed() {
    return this.#authContext.logoutFailed;
  }
  get opinionQuestionCategories() {
    return this.#opinionQuestionCategories;
  }
  get opinionQuestions() {
    return this.#opinionQuestions;
  }
  get nominations() {
    return this.#nominations;
  }
  get taskState() {
    return this.#taskState;
  }
  taskStateWith(overrides: TaskStateOverrides): TaskState {
    return taskStateOf({ ...this.#taskStateInput, ...overrides });
  }
  get flow() {
    return this.#flow;
  }
  goTo = async (to: RouteTarget, options?: { replace?: boolean }): ReturnType<ContestantMoveCommands['goTo']> => {
    const intent = intentOfRouteTarget(to);
    if (!intent) throw new Error(`Not a view of the Contestant App: ${JSON.stringify(to)}`);
    const moved = await this.#flow.moves.goTo({ ...intent, ...options } as Parameters<
      ContestantMoveCommands['goTo']
    >[0]);
    // The transport logs a move that threw. A refused one would otherwise leave a page where it is with no trace.
    if (moved.type === 'failure') log.error('A move of the Contestant App was refused.', { view: intent.view, moved });
    return moved;
  };
  get questionBlocks() {
    return this.#questionBlocks;
  }
  get questionsReady() {
    return this.#questionsReady;
  }
  get requiredInfoQuestions() {
    return this.#requiredInfoQuestions;
  }
  get unansweredOpinionQuestions() {
    return this.#unansweredOpinionQuestions;
  }
  get unansweredRequiredInfoQuestions() {
    return this.#unansweredRequiredInfoQuestions;
  }
  get userData() {
    return this.#userData;
  }
  get user() {
    return this.#user;
  }
  get entities() {
    return this.#entities;
  }
  get selectedEntity() {
    return this.#selectedEntity;
  }
  get homeRoute() {
    return this.#homeRoute;
  }
}

export function getContestantContext(): ContestantContext {
  return context.get();
}

/**
 * Initialize and return the context. This must be called before `getGlobalContext()` and cannot be called twice.
 * @returns The context object
 */
export function initContestantContext(): ContestantContext {
  return context.init(() => new ContestantContextProvider());
}
