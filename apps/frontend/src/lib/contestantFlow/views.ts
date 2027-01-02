import type { Route } from '#lib/routes/index.ts';

/** The entry screens: a signed-in caller is led from them to the app root. */
export const ENTRY_VIEWS = [
  'login',
  'loginEmail',
  'register',
  'registerCodeEmail',
  'registerCodeSignIn',
  'identityProviderError'
] as const;

/** The views open with or without a session. */
export const OPEN_VIEWS = ['emailSent', 'forgotPassword', 'help', 'privacy'] as const;

/** The views of a signed-in user that belong to no entity. */
export const USER_VIEWS = ['home', 'settings', 'passwordReset'] as const;

/** The views of one entity. Asked without an entity, they are resolved to the user's single entity. */
export const ENTITY_VIEWS = [
  'entityHome',
  'nominations',
  'nominationElections',
  'nominationConstituencies',
  'nominationDetails',
  'profile',
  'questions',
  'question',
  'preview'
] as const;

/** The entity views that open only while the entity has a nomination. */
export const NOMINATED_VIEWS: ReadonlyArray<EntityView> = ['profile', 'questions', 'question', 'preview'];

/** The steps of the nomination editor. */
export const EDITOR_VIEWS: ReadonlyArray<EntityView> = [
  'nominationElections',
  'nominationConstituencies',
  'nominationDetails'
];

export type EntryView = (typeof ENTRY_VIEWS)[number];
export type EntityView = (typeof ENTITY_VIEWS)[number];

/** A view that can be asked for by an address, a link or a program. */
export type AskableView = EntryView | (typeof OPEN_VIEWS)[number] | (typeof USER_VIEWS)[number] | EntityView;

/** The views shown only in place of another, when a condition of the asked one is not met. */
export type InPlaceView = 'gate' | 'selectEntity' | 'nothingToEdit' | 'readFailed' | 'entityReadFailed';

export type ContestantView = AskableView | InPlaceView;

/** The entity a view is about. */
export type EntityRef = { readonly type: string; readonly id: string };

/** What is asked for: a view and, for the views that have them, its entity and question. */
export type Intent = {
  readonly view: AskableView;
  readonly entity?: EntityRef;
  readonly questionId?: string;
  /** What the view's address carries beside these. No condition is decided on it. */
  readonly params?: Readonly<Record<string, string | ReadonlyArray<string>>>;
};

/** The conditions of the views, in the order they are asked. */
export type ConditionId =
  | 'signedOut'
  | 'registrationOffered'
  | 'entryHeld'
  | 'signedIn'
  | 'editsHere'
  | 'gatesPassed'
  | 'entitiesRead'
  | 'hasEntity'
  | 'ownEntity'
  | 'entityRead'
  | 'nominated'
  | 'editorOpen'
  | 'previewOpen';

/** The route of each askable view. */
export const VIEW_ROUTES: Readonly<Record<AskableView, Route>> = Object.freeze({
  login: 'ContestantAppLogin',
  loginEmail: 'ContestantAppLoginEmail',
  register: 'ContestantAppRegister',
  registerCodeEmail: 'ContestantAppRegisterCodeEmail',
  registerCodeSignIn: 'ContestantAppRegisterCodeSignIn',
  identityProviderError: 'ContestantAppIdentityProviderError',
  emailSent: 'ContestantAppEmailSent',
  forgotPassword: 'ContestantAppForgotPassword',
  help: 'ContestantAppHelp',
  privacy: 'ContestantAppPrivacy',
  home: 'ContestantAppHome',
  settings: 'ContestantAppSettings',
  passwordReset: 'ContestantAppResetPassword',
  entityHome: 'ContestantAppEntityHome',
  nominations: 'ContestantAppNominations',
  nominationElections: 'ContestantAppNominationElections',
  nominationConstituencies: 'ContestantAppNominationConstituencies',
  nominationDetails: 'ContestantAppNominationDetails',
  profile: 'ContestantAppProfile',
  questions: 'ContestantAppQuestions',
  question: 'ContestantAppQuestion',
  preview: 'ContestantAppPreview'
});

export function isEntryView(view: AskableView): view is EntryView {
  return (ENTRY_VIEWS as ReadonlyArray<string>).includes(view);
}

export function isEntityView(view: AskableView): view is EntityView {
  return (ENTITY_VIEWS as ReadonlyArray<string>).includes(view);
}
