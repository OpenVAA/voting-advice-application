import type {
  ContestantAdminRefusal,
  MAILING_PROBLEM_STATUSES,
  MailingStatus,
  MassMailProblem,
  MassMailVariable
} from '@openvaa/app-shared';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';

/** The label of each state of a mailing. */
export const MAILING_STATUS_LABELS: Readonly<Record<MailingStatus, TranslationKey>> = {
  draft: 'adminApp.mailings.statuses.draft',
  sending: 'adminApp.mailings.statuses.sending',
  sent: 'adminApp.mailings.statuses.sent',
  stopped: 'adminApp.mailings.statuses.stopped'
};

/** Why a recipient was not sent the mail. */
export const RECIPIENT_PROBLEM_LABELS: Readonly<Record<(typeof MAILING_PROBLEM_STATUSES)[number], TranslationKey>> = {
  failed: 'adminApp.mailings.progress.problems.failed',
  incomplete: 'adminApp.mailings.progress.problems.incomplete',
  gone: 'adminApp.mailings.progress.problems.gone',
  unknown: 'adminApp.mailings.progress.problems.unknown'
};

/** What each variable is filled with. */
export const VARIABLE_LABELS: Readonly<Record<MassMailVariable, TranslationKey>> = {
  'candidate.first_name': 'adminApp.mailings.variables.firstName',
  'candidate.last_name': 'adminApp.mailings.variables.lastName',
  'organization.name': 'adminApp.mailings.variables.organization',
  'nomination.election.name': 'adminApp.mailings.variables.election',
  'nomination.constituency.name': 'adminApp.mailings.variables.constituency',
  'account.email': 'adminApp.mailings.variables.email',
  'app.name': 'adminApp.mailings.variables.appName',
  'app.url': 'adminApp.mailings.variables.appUrl'
};

/** What keeps the texts from being sent; each takes the `language`, and those of a variable its `variable`. */
export const MAIL_PROBLEM_LABELS: Readonly<Record<MassMailProblem['code'], TranslationKey>> = {
  'default-missing': 'adminApp.mailings.problems.defaultMissing',
  'half-written': 'adminApp.mailings.problems.halfWritten',
  'unknown-variable': 'adminApp.mailings.problems.unknownVariable',
  'needs-account': 'adminApp.mailings.problems.needsAccount'
};

/** Why a preview, a test, a start or an announcement was refused. A refusal without a sentence of its own reads as a failure. */
export const MAILING_REFUSAL_LABELS: Readonly<Partial<Record<ContestantAdminRefusal, TranslationKey>>> = {
  'not-found': 'adminApp.mailings.refusals.notFound',
  'not-ready': 'adminApp.mailings.refusals.notReady',
  'no-address': 'adminApp.mailings.refusals.noAddress',
  empty: 'adminApp.mailings.refusals.empty',
  limit: 'adminApp.mailings.refusals.limit',
  changed: 'adminApp.mailings.refusals.changed',
  inactive: 'adminApp.mailings.refusals.inactive'
};
