/**
 * Constants of the invitation, registration and recovery flows: the subjects of the sign-in mail and of the recovery mail, the dataset rows each test file promises grants on, and the addresses those tests invent, under one prefix per spec or setup.
 *
 * Plain module, no Playwright import, so setups, teardowns, fixtures and unit tests can all read it.
 */

/**
 * The subject of the sign-in mail in English, as the `account-access` Edge Function ships it for a project that overrides neither the app name nor the subject: the default app name, then the subject.
 *
 * A literal, not an import of the function's templates: a test states the subject it expects, so a changed template fails here instead of being followed silently.
 */
export const SIGN_IN_LINK_EMAIL_SUBJECT = 'Election Compass: Sign-in link';

/** The subject of the sign-in mail in Finnish, as the `account-access` Edge Function ships it for a project with no overrides. */
export const SIGN_IN_LINK_EMAIL_SUBJECT_FI = 'Vaalikone: Kirjautumislinkki';

/** The subject of the password-recovery mail in English, for a project with no overrides. A literal, as the sign-in subject is, so a changed template fails here. */
export const RECOVERY_LINK_EMAIL_SUBJECT = 'Election Compass: Reset your password';

/**
 * External id of the candidate reserved for invitation tests in the `e2e/base` dataset.
 *
 * Seeded unconfirmed, with both names and no nomination, answer or editor: it can never be public, and seeding an invitation for it confirms it. A candidate admits one editor, so at most one invitation for it can be claimed at a time.
 */
export const INVITATION_CANDIDATE_EXTERNAL_ID = 'test-e2e-base-ca-invitation';

/**
 * External id of the organization reserved for invitation tests in the `e2e/base` dataset.
 *
 * Seeded unconfirmed, with a name and no nomination, answer or editor. An organization admits several editors.
 */
export const INVITATION_ORGANIZATION_EXTERNAL_ID = 'test-e2e-base-or-invitation';

/**
 * External id of the candidate reserved for registration tests in the `e2e/base` dataset.
 *
 * Seeded unconfirmed, with both names and no nomination, answer or editor, so it can never be public. A candidate admits one editor, so at most one invitation for it can be claimed at a time.
 */
export const REGISTRATION_CANDIDATE_EXTERNAL_ID = 'test-e2e-base-ca-registration';

/**
 * External id of the organization reserved for registration tests in the `e2e/base` dataset.
 *
 * Seeded unconfirmed, with a name and no nomination, answer or editor, so it can never be public.
 */
export const REGISTRATION_ORGANIZATION_EXTERNAL_ID = 'test-e2e-base-or-registration';

/** External id of the candidate reserved for password-recovery tests in the `e2e/base` dataset. Seeded as the registration candidate is. */
export const RECOVERY_CANDIDATE_EXTERNAL_ID = 'test-e2e-base-ca-recovery';

/** External id of the candidate the scans of the signed-out entry screens seed an open registration code for. Seeded as the registration candidate is. */
export const ENTRY_SCAN_OPEN_CODE_CANDIDATE_EXTERNAL_ID = 'test-e2e-base-ca-scan-open';

/** External id of the candidate the scans of the signed-out entry screens seed a used registration code for. Seeded as the registration candidate is. */
export const ENTRY_SCAN_USED_CODE_CANDIDATE_EXTERNAL_ID = 'test-e2e-base-ca-scan-used';

/** External id of the candidate the Admin App's account-flow tests make an admin the editor of, beside the admin grant, to show that such a user uses both apps. Seeded as the registration candidate is. */
export const ADMIN_FLOWS_CANDIDATE_EXTERNAL_ID = 'test-e2e-base-ca-admin-flows';

/** The local-part prefix of every address the invitation contract spec invents; its cleanup removes the users whose address begins with it. */
export const INVITATION_TEST_ADDRESS_PREFIX = 'invitation-contract-';

/**
 * The local-part prefix of every address the invitation landing spec invents; its cleanup removes the users and the invitations whose address begins with it.
 *
 * A prefix of its own, of which the contract spec's is no beginning and which is no beginning of the contract spec's: the two specs run side by side, and each removes everything under its own prefix.
 */
export const INVITATION_LANDING_ADDRESS_PREFIX = 'invitation-landing-';

/** The local-part prefix of every address the email-registration spec invents. */
export const EMAIL_REGISTRATION_ADDRESS_PREFIX = 'email-registration-';

/** The local-part prefix of every address the code-registration spec invents. */
export const CODE_REGISTRATION_ADDRESS_PREFIX = 'code-registration-';

/** The local-part prefix of every address the password-recovery spec invents. */
export const PASSWORD_RECOVERY_ADDRESS_PREFIX = 'password-recovery-';

/** The local-part prefix of every address the scans of the signed-out entry screens invent. */
export const ENTRY_SCAN_ADDRESS_PREFIX = 'entry-scan-';

/** The local-part prefix of the address of the user whose stored session has no password. */
export const PASSWORDLESS_SESSION_ADDRESS_PREFIX = 'passwordless-session-';

/** The local-part prefix of every address the candidate accessibility scans invent: the users whose mailed links open the confirm page under the stored candidate session. */
export const CONTESTANT_A11Y_SCAN_ADDRESS_PREFIX = 'contestant-a11y-scan-';

/** The local-part prefix of every address the Admin App's account-flow spec invents. */
export const ADMIN_ACCOUNT_FLOWS_ADDRESS_PREFIX = 'admin-account-flows-';

/** The local-part prefix of every address the scans of the Admin App's entry screens invent. They run beside the account-flow spec's journeys, so they clean up under a prefix of their own. */
export const ADMIN_ENTRY_SCAN_ADDRESS_PREFIX = 'admin-entry-scan-';

/** The local-part prefix of every address the candidate-mail spec invents: its candidates and the admin who sends them mail. */
export const CANDIDATE_MAIL_ADDRESS_PREFIX = 'candidate-mail-';

/** The prefix of the address, and of the candidate's last name, that the walk through the Contestant App's Commands makes. */
export const CONTESTANT_COMMANDS_ADDRESS_PREFIX = 'contestant-commands-';

/** The local-part prefix of every address the branding editor's spec invents: its project admin, its project editor, the editor of its candidate and its user with no grant. */
export const BRANDING_EDITOR_ADDRESS_PREFIX = 'branding-editor-';

/** The local-part prefix of every address the branded-mail spec invents: the invited addresses of its sign-in mails and the users of its recovery mails. */
export const BRANDING_MAIL_ADDRESS_PREFIX = 'branding-mail-';

/** The local-part prefix of every address the Admin App's contestant-management spec invents: its admins and the editors of its reserved contestants. */
export const ADMIN_CONTESTANTS_ADDRESS_PREFIX = 'admin-contestants-';

/** The local-part prefix of every address the Admin App's nomination-review spec invents: its admins, its project editor and the editors of its reserved candidates. */
export const ADMIN_NOMINATION_REVIEW_ADDRESS_PREFIX = 'admin-nomination-review-';

/** The local-part prefix of every address the Admin App's question-management spec invents: the admin it signs in as. */
export const ADMIN_QUESTIONS_ADDRESS_PREFIX = 'admin-questions-';

/** The local-part prefix of the address of the admin the Admin App's accessibility scans sign in as. */
export const ADMIN_A11Y_SCAN_ADDRESS_PREFIX = 'e2e-admin-a11y-scan-';

/** The local-part prefix of every address of the walk that sets a project up in the Admin App: the admin it signs in as and the candidates it invites. */
export const ADMIN_PROJECT_SETUP_ADDRESS_PREFIX = 'e2e-admin-project-setup-';

/** The local-part prefix of the address of the admin who sets a project up with the wizard. */
export const ADMIN_SETUP_WIZARD_ADDRESS_PREFIX = 'e2e-admin-setup-wizard-';

/** The local-part prefix of every address the opt-in screenshots of the translation review invent: the user its used code registers. */
export const TRANSLATION_REVIEW_SHOTS_ADDRESS_PREFIX = 'translation-review-shots-';

/** The local-part prefix of every address the opt-in downstream-fixture spec invents: the admin it signs in as. */
export const DOWNSTREAM_FIXTURE_ADDRESS_PREFIX = 'downstream-fixture-';

/** The local-part prefix of every address the opt-in central-recovery spec invents: the admins whose recovery it asks on the central host. */
export const CENTRAL_RECOVERY_ADDRESS_PREFIX = 'central-recovery-';

/** The local-part prefix of every address the opt-in admin-across-hosts spec invents: its administrators and the people it invites. */
export const ADMIN_ACROSS_HOSTS_ADDRESS_PREFIX = 'admin-across-hosts-';

/** The local-part prefix of every address the opt-in two-project-isolation spec invents: the admins and reporters of its two projects. */
export const TWO_PROJECT_ISOLATION_ADDRESS_PREFIX = 'two-project-isolation-';

/** The local-part prefix of every address the opt-in edge-host-mode spec writes: the admins, candidates' editors and public contact of its projects. */
export const EDGE_HOST_MODE_ADDRESS_PREFIX = 'edge-host-mode-';

/** The local-part prefix of every address the support-fallback spec writes: its admin and its typed reply address. */
export const SUPPORT_FALLBACK_ADDRESS_PREFIX = 'e2e-support-fallback-';

/** The local-part prefix of every address the support-tickets spec writes: its admins and its contestant. */
export const SUPPORT_TICKETS_ADDRESS_PREFIX = 'e2e-support-tickets-';

/** The local-part prefix of every address the support-notify spec writes: its admins, its reporter and its typed reply address. */
export const SUPPORT_NOTIFY_ADDRESS_PREFIX = 'e2e-support-notify-';

/** The local-part prefix of the address of the admin the locale-subset spec registers. */
export const PERM_LOCALE_SUBSET_ADDRESS_PREFIX = 'e2e-perm-locale-subset-admin-';

/**
 * Every address prefix of this module, one per spec or setup.
 *
 * A cleanup removes the users and invitations whose address begins with its own prefix, so no member may be the beginning of another: the specs run side by side.
 */
export const INVITATION_ADDRESS_PREFIXES: ReadonlyArray<string> = Object.freeze([
  INVITATION_TEST_ADDRESS_PREFIX,
  INVITATION_LANDING_ADDRESS_PREFIX,
  EMAIL_REGISTRATION_ADDRESS_PREFIX,
  CODE_REGISTRATION_ADDRESS_PREFIX,
  PASSWORD_RECOVERY_ADDRESS_PREFIX,
  ENTRY_SCAN_ADDRESS_PREFIX,
  PASSWORDLESS_SESSION_ADDRESS_PREFIX,
  CONTESTANT_A11Y_SCAN_ADDRESS_PREFIX,
  ADMIN_ACCOUNT_FLOWS_ADDRESS_PREFIX,
  ADMIN_ENTRY_SCAN_ADDRESS_PREFIX,
  CANDIDATE_MAIL_ADDRESS_PREFIX,
  CONTESTANT_COMMANDS_ADDRESS_PREFIX,
  ADMIN_CONTESTANTS_ADDRESS_PREFIX,
  ADMIN_NOMINATION_REVIEW_ADDRESS_PREFIX,
  ADMIN_QUESTIONS_ADDRESS_PREFIX,
  ADMIN_A11Y_SCAN_ADDRESS_PREFIX,
  ADMIN_PROJECT_SETUP_ADDRESS_PREFIX,
  ADMIN_SETUP_WIZARD_ADDRESS_PREFIX,
  BRANDING_EDITOR_ADDRESS_PREFIX,
  BRANDING_MAIL_ADDRESS_PREFIX,
  TRANSLATION_REVIEW_SHOTS_ADDRESS_PREFIX,
  DOWNSTREAM_FIXTURE_ADDRESS_PREFIX,
  CENTRAL_RECOVERY_ADDRESS_PREFIX,
  ADMIN_ACROSS_HOSTS_ADDRESS_PREFIX,
  TWO_PROJECT_ISOLATION_ADDRESS_PREFIX,
  EDGE_HOST_MODE_ADDRESS_PREFIX,
  SUPPORT_FALLBACK_ADDRESS_PREFIX,
  SUPPORT_TICKETS_ADDRESS_PREFIX,
  SUPPORT_NOTIFY_ADDRESS_PREFIX,
  PERM_LOCALE_SUBSET_ADDRESS_PREFIX
]);

/**
 * A fresh address for one invitation test.
 *
 * Unique per call, so no request of a run meets the one-mail-per-address interval of another request or of an earlier run. Lower-case, which is how the database stores an invited address.
 *
 * @param prefix - The local-part prefix of the spec that invents the address; the contract spec's by default.
 * @returns `<prefix><uuid>@test.openvaa.local`.
 */
export function freshInvitationAddress(prefix: string = INVITATION_TEST_ADDRESS_PREFIX): string {
  return `${prefix}${crypto.randomUUID()}@test.openvaa.local`;
}

/** A password the auth service's policy accepts, unique per call. */
export function freshPassword(): string {
  return `${crypto.randomUUID()}-Aa1!`;
}
