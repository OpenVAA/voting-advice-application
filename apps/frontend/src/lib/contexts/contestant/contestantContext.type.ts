import type { EntityNames, EntityNotices } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { AnyQuestionVariant, Constituency, Election, QuestionCategory } from '@openvaa/data';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type {
  BasicUserData,
  DataWriter,
  DesiredNomination,
  DismissNoticeResult,
  EntityNomination,
  NominationContest,
  NominationParentOption,
  RequestNameChangeResult,
  SetEntityNominationsResult,
  UserEntity
} from '#lib/api/base/dataWriter.type.ts';
import type { EntryFlow, EntryLinkRefusal, EntryLinkRequest } from '#lib/auth/entryFlow/index.ts';
import type { ActAsState } from '#lib/auth/index.ts';
import type { ContestantMoveCommands } from '#lib/commands/contestant/moves.ts';
import type { TaskState, TaskStateInput } from '#lib/contestant/tasks/index.ts';
import type { ContestantLoginError } from '#lib/contestant/utils/loginError.ts';
import type { RouteTarget } from '#lib/contestantFlow/address.ts';
import type { ContestantFlow } from '#lib/contestantFlow/contestantFlow.svelte.ts';
import type { AppContext } from '../app';
import type { AuthContext } from '../auth';
import type { QuestionBlocks } from '../utils/questionBlocks';
import type { EntityUserDataState } from './entityUserDataState.type';

export type ContestantContext = AppContext &
  AuthContext & {
    ////////////////////////////////////////////////////////////////////
    // Properties matching those in the VoterContext
    ////////////////////////////////////////////////////////////////////

    /**
     * Whether `Election`s can be selected.
     */
    electionsSelectable: boolean;
    /**
     * Whether `Constituency`s can be selected.
     */
    constituenciesSelectable: boolean | undefined;
    /**
     * The `Election`s the entity is nominated in.
     */
    selectedElections: Array<Election>;
    /**
     * The `Constituency`s the entity is nominated in.
     */
    selectedConstituencies: Array<Constituency>;
    /**
     * The non-opinion `QuestionCategory`s applicable to the selected `Election`s and `Constituency`s.
     * NB. When accessing the `Question`s in the categories, use the `getApplicableQuestions({election, constituency})` method.
     */
    infoQuestionCategories: Array<QuestionCategory>;
    /**
     * The non-opinion `Question`s applicable to the selected `Election`s and `Constituency`s.
     */
    infoQuestions: Array<AnyQuestionVariant>;
    /**
     * The matching `QuestionCategory`s applicable to the selected `Election`s and `Constituency`s.
     * NB. When accessing the `Question`s in the categories, use the `getApplicableQuestions({election, constituency})` method.
     */
    opinionQuestionCategories: Array<QuestionCategory>;
    /**
     * The matching `Question`s applicable to the selected `Election`s and `Constituency`s.
     */
    opinionQuestions: Array<AnyQuestionVariant>;
    /**
     * The applicable opinion `Question`s applicable to the selected `Election`s and `Constituency`s.
     */
    questionBlocks: QuestionBlocks;
    /**
     * Whether the question lists and blocks were rolled up for a loaded entity with at least one selected election, or are empty because the entity's nominations name no election the data root holds, which leaves it asked no question. While it is `false` an empty list means "not loaded yet"; once it is `true` an empty list means the entity is asked no such question. It is written together with the lists, so the two never disagree. A reactive accessor: read `ctx.questionsReady`, never destructure.
     */
    questionsReady: boolean;

    ////////////////////////////////////////////////////////////////////
    // Wrappers for DataWriter methods NB. These automatically handle authentication
    ////////////////////////////////////////////////////////////////////

    /**
     * Sign in with an address and a password, forget what the entry flow holds and go to the app, or to `redirectTo` in it. A page that calls it holds a `BotCheck`. A stable function, safe to destructure.
     * @returns A `Promise` resolving once the navigation has ended, or to the status the sign-in was `refused` with: 500 when it got no answer. It never rejects.
     */
    signIn: (credentials: { email: string; password: string; redirectTo?: string }) => Promise<{ refused?: number }>;
    /**
     * Sign in with a used registration code and the password of the account that used it, otherwise as `signIn` does. A stable function, safe to destructure.
     * @returns A `Promise` that resolves as that of `signIn` does.
     */
    signInWithCode: (credentials: { code: string; password: string }) => Promise<{ refused?: number }>;
    /**
     * Ask what a registration code names, and hold a valid or used one in the entry flow for the screen that uses it next, in place of what the flow held. A stable function, safe to destructure.
     * @param code - The code as the user gave it.
     * @returns A `Promise` resolving to `'valid'`, `'used'` or `'unknown'`, and rejecting when the request fails: with a `TooManyRequestsError` over the per-caller limit.
     */
    checkInvitationCode: (opts: { code: string }) => ReturnType<DataWriter['checkInvitationCode']>;
    /**
     * Post one intent of the signed-in identity-provider account to the endpoint it saves its details through: `save` its party's names and the address it gives, `resend` the link of the address awaiting proof, or `acknowledge` the notice shown after the identity provider found the account. A stable function, safe to destructure.
     * @param opts - The intent and what it carries.
     * @returns A `Promise` resolving to the endpoint's result, or to `undefined` when it gave none. It never rejects.
     */
    registerIdentityProviderAccount: DataWriter['registerIdentityProviderAccount'];
    /**
     * Logout the user and redirect to the login page. It asks nothing: the caller holds what the user answered. After a successful sign-out, a page that guards unsaved edits discards them.
     * @param options - `reason`: why the session ends, which the login page receives as its `errorMessage` and the login screen states, for a logout the user did not press for, such as `loggedOutAutomatically` at the end of a logout count. A logout the user pressed for carries none. Overlapping calls are one logout, which carries the first call's reason.
     * @returns A `Promise` resolving when the edits are discarded and the redirection is complete, and rejecting when the sign-out failed, having shown nothing itself: nothing is discarded, reset or navigated, and `logoutFailed` is true for the contestant layout to show.
     */
    logout: (options?: { reason?: ContestantLoginError }) => Promise<void>;
    /**
     * Whether the last logout's sign-out failed, which the contestant layout tells the user. The next logout clears it when it starts.
     *
     * A reactive accessor: read it as `contestantCtx.logoutFailed` inside the tracking scope and never destructure it.
     */
    readonly logoutFailed: boolean;
    /**
     * Forget that the last logout's sign-out failed. For the message that tells the user, when it is closed. A stable function, safe to destructure.
     */
    clearLogoutFailure: () => void;
    /**
     * Record the signed-in user’s acceptance of the terms of use for the served project. Recording an acceptance that already exists is not an error.
     * @returns A `Promise` resolving to an `DataApiActionResult` object, and rejecting when the write fails.
     */
    acceptTermsOfUse: () => Promise<DataApiActionResult>;
    /**
     * Write the whole set of nominations of the entity the route names, in one call: a stored nomination the set leaves out is removed. A stable function, safe to destructure, which reads the selected entity when it is called.
     * @param nominations - Every nomination the entity is to have.
     * @param readFrom - The entity's nominations in the write's reach as they were read when `nominations` was computed. The write is refused as `changed` when the stored ones differ.
     * @returns A `Promise` resolving to what was stored or to a named refusal, and rejecting when the route names no entity the user is listed with or the write fails. A rejection's message can hold the backend's own text: the caller logs it and shows a message of its own.
     */
    setEntityNominations: (
      nominations: ReadonlyArray<DesiredNomination>,
      readFrom: ReadonlyArray<EntityNomination>
    ) => Promise<SetEntityNominationsResult>;
    /**
     * Read the entities the entity the route names may stand under, each with the contests asked about at which it is nominated. A stable function, safe to destructure, which reads the selected entity and the locale when it is called.
     * @param contests - The elections and constituencies to say of each option whether it is nominated there.
     * @returns A `Promise` resolving to the options, or to `undefined` when the read is refused, and rejecting when the route names no entity the user is listed with or the read fails.
     */
    getNominationParentOptions: (
      contests: ReadonlyArray<NominationContest>
    ) => Promise<Array<NominationParentOption> | undefined>;
    /**
     * Ask an administrator to change the names of the entity the route names. A stable function, safe to destructure, which reads the selected entity when it is called.
     * @param names - The names asked for, as `DataWriter.requestNameChange` takes them.
     * @returns A `Promise` resolving to the request's outcome, and rejecting when the route names no entity the user is listed with or the request fails.
     */
    requestNameChange: (names: EntityNames) => Promise<RequestNameChangeResult>;
    /**
     * Read the pending name request and the undismissed decided notices of the entity the route names, by its editor or by an administrator acting as it. A stable function, safe to destructure, which reads the selected entity synchronously when it is called, so a tracking scope that calls it reads again when the entity changes.
     * @returns A `Promise` resolving to the notices, or to `undefined` when the route names no entity, and rejecting when the read fails.
     */
    getNotices: () => Promise<EntityNotices | undefined>;
    /**
     * Dismiss one decided notice of the entity the route names. An administrator acting as the entity dismisses nothing: the notice is its own users'. A stable function, safe to destructure.
     * @param id - The notice's id.
     * @returns A `Promise` resolving to `success`, or to `failure` for a refused or failed write and while acting as the entity.
     */
    dismissNotice: (id: Id) => Promise<DismissNoticeResult>;

    ////////////////////////////////////////////////////////////////////
    // Other properties specific to ContestantContext
    ////////////////////////////////////////////////////////////////////

    /**
     * An extended reactive object that holds all data owned by the user.
     *
     * NB. Before using the object, its `init` method must be called with the initial `EntityUserData`.
     */
    userData: EntityUserDataState;
    /**
     * The signed-in user, as the load of the protected tree read it, or `undefined` on a page outside that tree.
     *
     * A reactive accessor derived from page data: read it as `contestantCtx.user` inside the tracking scope and never destructure it.
     */
    user: BasicUserData | undefined;
    /**
     * The entities the signed-in user edits, of the types the project serves. Empty when the page data holds no list: on a page outside the protected tree, and while the user must pass a gate. While an administrator acts as an entity, that entity alone, or empty while its read is not in the page data.
     *
     * A reactive accessor derived from page data: read it as `contestantCtx.entities` inside the tracking scope and never destructure it.
     */
    entities: ReadonlyArray<UserEntity>;
    /**
     * The entry of `entities` that the route's `entityType` and `entityId` params name together, or `undefined` when the route names no entity or names one that is not in the list. While an administrator acts as an entity, it is built from the entity-level read of the entity the params name, with its confirmation. Its names are those of the entity the entity-level load read, when the page data holds that entity: the load reruns on a move to another section of the entity, so a name changed elsewhere is shown on the next such move.
     *
     * A reactive accessor derived from page data and the route params: read it as `contestantCtx.selectedEntity` inside the tracking scope and never destructure it.
     */
    selectedEntity: UserEntity | undefined;
    /**
     * The built route that "home" leads to from the current page: the home of the entity the route's `entityType` and `entityId` params name together, and the app root on a page whose route names no entity. The rule is `contestantHomeRoute` in `#lib/routes/index.ts`.
     *
     * A reactive accessor derived from the route params: read it as `contestantCtx.homeRoute` inside the tracking scope and never destructure it.
     */
    homeRoute: string;

    ////////////////////////////////////////////////////////////////////
    // The entry flow: what is kept between the screens that lead to a mailed link
    ////////////////////////////////////////////////////////////////////

    /**
     * What the entry flow holds: a checked registration code with its status, the one link request the "email sent" screen can repeat, both, or `undefined` when nothing is held. It is kept in the memory of this context instance alone, so it is gone when the tab reloads, and it is cleared on logout.
     *
     * A reactive accessor replaced wholesale on every change: read it as `contestantCtx.entryFlow` inside the tracking scope and never destructure it.
     */
    readonly entryFlow: EntryFlow | undefined;
    /**
     * Ask for a link to be mailed, and hold the request so that it can be repeated. The origin decides which request is made: a password-recovery link for the forgot-password page, a sign-in link for every other origin. A stable function, safe to destructure.
     *
     * The returned promise tells its caller nothing of an answer about the address: it resolves alike when the request succeeded, when it failed, and when it had not answered within the settle bound, and nothing of an answer is kept. The one outcome it passes on is a refusal over the per-caller limit, which the function makes before it reads the address: the promise then resolves to the wait, and the request is not held. A screen shows that wait and stays; otherwise it moves on.
     * @param request - Where the request is made from, and the address, the registration code or both that it is made with.
     * @returns A `Promise` that resolves to the wait of a refusal over the per-caller limit, or to nothing once the request has settled or the bound has passed, and never rejects.
     */
    sendEntryLink: (request: EntryLinkRequest) => Promise<EntryLinkRefusal | undefined>;
    /**
     * Repeat the held link request and hold it again with the time it settled. Does nothing when no request is held. A refusal over the per-caller limit keeps the held request as it was. A stable function, safe to destructure.
     * @returns A `Promise` that resolves as that of `sendEntryLink` does, and never rejects.
     */
    resendEntryLink: () => Promise<EntryLinkRefusal | undefined>;
    /**
     * Forget everything the entry flow holds. For a screen that ends the flow by signing the user in. A stable function, safe to destructure.
     */
    clearEntryFlow: () => void;

    /**
     * The entity an administrator edits as its own users would, and the lock that holds for those users, or `undefined` when the signed-in user edits under their own grant. Set by the server load alone.
     *
     * A reactive accessor derived from page data: read it as `contestantCtx.actAs` inside the tracking scope and never destructure it.
     */
    actAs: ActAsState | undefined;
    /**
     * Whether the signed-in user is barred from changing anything of the entity: the app setting `access.contestantEditing` is `locked`, which the database enforces for the entity's own users. The lock is effective: it is false while an administrator acts as the entity, and the lock that holds for the entity's own users is then `actAs.contestantLock`. A reactive accessor: read `ctx.answersLocked`, never destructure.
     */
    answersLocked: boolean;
    /**
     * Whether the signed-in user is barred from adding or changing the entity's nominations: the app setting `access.contestantEditing` is `nominationsLocked` or `locked`, which the database enforces for the entity's own users. The lock is effective: it is false while an administrator acts as the entity, and the lock that holds for the entity's own users is then `actAs.contestantLock`. A reactive accessor: read `ctx.nominationsLocked`, never destructure.
     */
    nominationsLocked: boolean;
    /**
     * Whether the nomination editor lets the selected entity in, as `nominationEntryOfferedOf` answers over the two locks, the elections' nomination shapes and the entity's type; false while no entity is selected. A reactive accessor: read `ctx.nominationEntryOffered`, never destructure.
     */
    nominationEntryOffered: boolean;
    /**
     * Required info `Question`s.
     */
    requiredInfoQuestions: Array<AnyQuestionVariant>;
    /**
     * The required info `Question`s that are yet to be answered.
     */
    unansweredRequiredInfoQuestions: Array<AnyQuestionVariant>;
    /**
     * The opinion `Question`s that are yet to be answered.
     */
    unansweredOpinionQuestions: Array<AnyQuestionVariant>;
    /**
     * The nominations of the entity on the page, as the entity-level load read them: an empty list for an entity with none, and `undefined` on a page whose data holds no entity.
     *
     * A reactive accessor derived from page data: read it as `contestantCtx.nominations` inside the tracking scope and never destructure it. It follows the load and not the store, so it changes when that load reruns.
     */
    nominations: ReadonlyArray<EntityNomination> | undefined;
    /**
     * The state of the tasks of the entity the route names: its tasks, the next step, whether the preview is open, whether every status is decided (`known`) and whether every task is complete (`allComplete`). Whether the entity has a nomination is read from the page data; the counts are read from the store and the question lists, and only while the store holds the entity the route names and `questionsReady` is true. The rules are `taskStateOf` in `#lib/contestant/tasks/index.ts`.
     *
     * A reactive accessor replaced wholesale on every change: read it as `contestantCtx.taskState` inside the tracking scope and never destructure it.
     */
    taskState: TaskState;
    /**
     * The task state as it will be once a page's draft is saved: `taskStateOf` over the input `taskState` is built from, with `overrides` replacing the members the draft changes. While the entity is not known the state is not known, whatever the overrides.
     *
     * A stable method: call it as `contestantCtx.taskStateWith(...)` inside the tracking scope that reads its result, so the input it reads is tracked there.
     * @param overrides - The counts, the first unanswered opinion question and the name flag as the draft leaves them. A member left out keeps the saved value.
     * @returns A fresh state.
     */
    taskStateWith: (overrides: TaskStateOverrides) => TaskState;
    /**
     * The browser's side of the app's view controller: what the address asks for, what is shown for it, what is open and the next step, with a port for a program that drives the app.
     *
     * A stable reference whose members are reactive: read them as `contestantCtx.flow.X` inside the tracking scope.
     */
    readonly flow: ContestantFlow;
    /**
     * Go to a view of the app, through its view controller: the `goTo` Command. A page names the view by its route, with the params the route takes; the entity is the one on the screen unless the target names one.
     *
     * A stable function. It resolves when the navigation has ended, with what the controller shows for the view; a navigation that failed is an `error` result.
     */
    goTo: (to: RouteTarget, options?: { replace?: boolean }) => ReturnType<ContestantMoveCommands['goTo']>;
  };

/**
 * The members of the task state's input that a saving page's draft can change: the required info and the name on the profile page, the opinion questions on a question page.
 */
export type TaskStateOverrides = Partial<
  Pick<
    TaskStateInput,
    'unansweredRequiredInfoCount' | 'requiredNameMissing' | 'unansweredOpinionCount' | 'firstUnansweredOpinionId'
  >
>;
