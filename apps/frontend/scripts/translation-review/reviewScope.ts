/**
 * The scope of the native review of the Contestant App's Finnish and Swedish text: which catalogue files and keys are in it, which rows a reviewer reads first, the order of the candidate's screens and the sections of the sheet. See phase 206.
 */

/** The locales a review sheet is made for. */
export const REVIEW_LOCALES = ['fi', 'sv'] as const;

/** A locale a review sheet is made for. */
export type ReviewLocale = (typeof REVIEW_LOCALES)[number];

/** Every catalogue file whose name starts with this is in scope whole. */
export const CONTESTANT_FILE_PREFIX = 'contestantApp.';

/** The shared catalogue files in scope whole: the candidate flow shows some of their keys, and the rest are sorted into the last section. */
export const SHARED_FILES = ['dynamic.json', 'common.json', 'components.json', 'authConfirm.json'] as const;

/** The Admin App catalogue files whose leaves added or changed since {@link ADMIN_DRAFT_BASE} are in scope. */
export const ADMIN_FILE_PREFIX = 'adminApp.';

/** The commit before the Admin App's contestant-management drafts were written. */
export const ADMIN_DRAFT_BASE = 'a79b22bff';

/** The voters' app keys whose Swedish text was machine-translated and approved unread; in scope for `sv` only. */
export const VOTER_SV_KEYS = [
  'components.video.mute',
  'components.video.replay',
  'components.video.unmute',
  'entityFilters.numeric.maxLabel',
  'feedback.error.emailSubject',
  'feedback.send',
  'privacy.analytics.title',
  'privacy.cookies.content',
  'results.alliance.numShown'
] as const;

/** The catalogue keys a reviewer reads first: the Contestant App's names and the sentences that embed them, the entry-flow strings no native speaker has read, the Swedish sign-in label and the message shown after a refused nomination save. */
export const READ_FIRST_KEYS: ReadonlySet<string> = new Set([
  'dynamic.contestantAppName.candidate',
  'dynamic.contestantAppName.organization',
  'dynamic.contestantAppName.candidateAndOrganization',
  'dynamic.contestantAppNotAccessible.title',
  'dynamic.contestantAppNotAccessible.content',
  'contestantApp.notSupported.title',
  'contestantApp.notSupported.content',
  'contestantApp.help.ingress',
  'common.login',
  'contestantApp.nominations.error.changed',
  'about.content',
  'adminApp.login.errors.linkFailed',
  'authConfirm.cancel',
  'authConfirm.continue',
  'authConfirm.intro.magiclink',
  'authConfirm.intro.recovery',
  'authConfirm.signedIn',
  'authConfirm.title',
  'common.logoutFailed',
  'common.logoutUnsavedChanges',
  'contestantApp.common.contactSupportLink',
  'contestantApp.error.readFailed.content',
  'contestantApp.error.readFailed.tryAgain',
  'contestantApp.home.emailTask',
  'contestantApp.identityProvider.alreadyRegistered.none',
  'contestantApp.identityProvider.alreadyRegistered.pending',
  'contestantApp.identityProvider.alreadyRegistered.proved',
  'contestantApp.identityProvider.awaitingConfirmation',
  'contestantApp.identityProvider.emailInUse',
  'contestantApp.identityProvider.emailIntro',
  'contestantApp.identityProvider.emailTakenNotice',
  'contestantApp.identityProvider.error.cancelled.content',
  'contestantApp.identityProvider.error.cancelled.support',
  'contestantApp.identityProvider.error.cancelled.title',
  'contestantApp.identityProvider.error.noRetry.content',
  'contestantApp.identityProvider.error.noRetry.title',
  'contestantApp.identityProvider.error.retry.content',
  'contestantApp.identityProvider.error.retry.support',
  'contestantApp.identityProvider.error.retry.title',
  'contestantApp.identityProvider.error.tryAgain',
  'contestantApp.identityProvider.heroEmoji',
  'contestantApp.identityProvider.identified',
  'contestantApp.identityProvider.nameIntro',
  'contestantApp.identityProvider.nameRequired',
  'contestantApp.identityProvider.saveFailed',
  'contestantApp.identityProvider.signInEmail',
  'contestantApp.identityProvider.title.alreadyRegistered',
  'contestantApp.identityProvider.title.complete',
  'contestantApp.login.emailTaken',
  'contestantApp.login.signInWithEmail',
  'contestantApp.login.title',
  'contestantApp.nominations.add',
  'contestantApp.nominations.deleteCancel',
  'contestantApp.nominations.deleteConfirm',
  'contestantApp.nominations.deletePrompt',
  'contestantApp.nominations.delete',
  'contestantApp.nominations.deleted',
  'contestantApp.nominations.edit',
  'contestantApp.nothingToEdit.nextStepsNoAddress',
  'contestantApp.nothingToEdit.settings',
  'contestantApp.register.heroEmoji',
  'contestantApp.register.identityProvider.intro.candidate',
  'contestantApp.register.identityProvider.intro.organization',
  'contestantApp.register.identityProvider.redirectInfo',
  'contestantApp.register.identityProvider.types.candidate',
  'contestantApp.register.identityProvider.types.legend',
  'contestantApp.register.identityProvider.types.organization',
  'contestantApp.register.identityProvider.types.required',
  'contestantApp.register.modes.identityProvider',
  'contestantApp.register.registeredNotice.content',
  'contestantApp.register.registeredNotice.title',
  'contestantApp.register.signIn.failed',
  'contestantApp.settings.emailPendingInfo',
  'contestantApp.settings.saveEmail'
]);

/** Admin App draft keys under these prefixes are read first: the labels of a contestant's history. */
export const READ_FIRST_KEY_PREFIXES = ['adminApp.contestants.history.', 'adminApp.contestants.summary.'] as const;

/** The mails whose every sentence is read first: the two notices, which carry no link. */
export const READ_FIRST_MAILS: ReadonlySet<string> = new Set([
  'ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES',
  'REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES'
]);

/** The name a reviewer sees for each mail. */
export const MAIL_NAMES: Readonly<Record<string, string>> = {
  SIGN_IN_MAIL_TEMPLATES: 'sign-in',
  RECOVERY_MAIL_TEMPLATES: 'recovery',
  ADDRESS_CONFIRMATION_MAIL_TEMPLATES: 'address confirmation',
  ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES: 'address-change notice',
  REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES: 'request-outcome notice'
};

/** The candidate's screens in the order the flow meets them, each matched against the screens of a key; a key on none of them comes after all. */
export const FLOW_ORDER: ReadonlyArray<readonly [string, RegExp]> = [
  ['login', /contestant\/(login|forgot-password|password-reset)\b/],
  ['register', /contestant\/register\b/],
  ['email sent', /contestant\/email-sent\b/],
  ['confirm page', /confirm page/],
  ['set-password', /gate: set-password/],
  ['terms of use', /gate: terms-of-use/],
  ['identity provider', /gate: identity-provider/],
  ['home', /(^|[\s(,;])contestant(\/\[entityType[^/]*\/\[entityId[^/,;)]*)?($|[,;)])|contestant\/\[\.\.\.page/],
  ['nominations', /contestant\/\S*\/nominations\b/],
  ['profile', /contestant\/\S*\/profile\b/],
  ['questions', /contestant\/\S*\/questions\b/],
  ['preview', /contestant\/\S*\/preview\b/],
  ['settings', /contestant\/settings\b/]
];

/** The sections of a sheet, in order. */
export const SECTIONS = {
  1: 'Contestant App',
  2: 'Mails',
  3: 'Admin App drafts',
  4: "Voters' app strings (sv)",
  5: 'Also used elsewhere / not seen in the candidate flow'
} as const;

/** The number of a section. */
export type Section = keyof typeof SECTIONS;
