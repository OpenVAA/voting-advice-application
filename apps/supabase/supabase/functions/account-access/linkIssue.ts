/**
 * The order of a link issue: the sign-up check, the project's mail settings, the redirect check, the eligibility question, the issue, the mail, the release of a slot nothing was mailed for, and the completion witness.
 *
 * Three requests are issued in that one order, each through {@link issue}. A link request asks the database whether a sign-in mail may go to an address or to the holder of a code. A recovery request asks it which mail, if any, an address earns: the recovery mail for an account that holds a grant, the sign-in mail for an address that has only an invitation. A recovery request that names no project (`centralRecovery.ts`) asks the same of the whole deployment. They differ only in their {@link LinkIssueScope}: the origin a link starts with, the mail settings, the eligibility question and the release of its slot.
 *
 * Every effect is a dependency passed in, so each path through the order is a unit test. The module has no Deno imports, no URL imports, no reference to the Deno global and no client.
 *
 * THE ORDER IS THE CONTRACT. Both deployment checks come before the database is asked about the address, so a deployment that must not issue links takes no slot. The project's mail settings are read after the sign-up check and before the redirect check, because they decide the locale of the confirm page when the request names none the project offers; a read that fails leaves the shipped texts and never stops the mail. For a sign-in mail the user is created without a password before the token is minted, so nobody is given a password they did not choose. For a recovery mail no user is created at all: the token is minted for the account the database named. A slot that was taken and then mailed nothing is given back, so the address is not locked out for its interval with no mail.
 */

import { describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { eligibility } from '../_shared/linkEligibility.ts';
import { mailSettingsOrEmpty } from '../_shared/mailSettings.ts';
import { renderRecoveryMail, renderSignInMail, resolveMailLocale } from '../_shared/mailTemplates.ts';
import { linkOrigin } from '../_shared/servedProject.ts';
import { confirmPageUrl, mintAccountLink } from '../_shared/signInLink.ts';
import type { CountMail, Log } from '../_shared/failureDetail.ts';
import type { LinkEligibility } from '../_shared/linkEligibility.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { MailSender } from '../_shared/mailTransport.ts';
import type { LinkMinter } from '../_shared/signInLink.ts';
import type { RequestLinkRequest, RequestRecoveryRequest } from './contract.ts';

/** Whether a mail was handed to the transport. */
export type LinkIssueOutcome = 'sent' | 'not-sent';

/** The effects every link issue has, whomever it is served for: the minting effects of {@link LinkMinter} and the rest. */
export interface LinkIssueCore extends LinkMinter {
  /** Whether the served auth settings say public sign-up is disabled and addresses are confirmed by mail only. */
  signUpClosed(): Promise<boolean>;
  /** Whether the auth service admits the confirm page URL as a redirect target. */
  redirectAdmitted(confirmPageUrl: string): Promise<boolean>;
  /** Hand one mail to the transport, sent as the given sender. Resolves once the transport has accepted it. */
  sendMail(mail: OutgoingMail, sender: MailSender): Promise<void>;
  /** Record the outcome on a completion record the service role opened. Resolves without writing in a database that holds no witness. */
  completeWitness(id: string, outcome: LinkIssueOutcome): Promise<void>;
  /** Count one mail for whom the request is served for. */
  countMail: CountMail;
  /** Write one log line. It never receives an address, a code, a token hash, a link or a request; only a `mail` line names the mail's locale. */
  log: Log;
}

/** Every effect of a link issue for a served project. */
export interface LinkIssueDeps extends LinkIssueCore {
  /** The project's own origin, where a Contestant App link starts. */
  origin: string;
  /** The origin the Admin App is served on, where an Admin App link starts. */
  adminOrigin: string;
  /** The project's mail settings. Rejects when they cannot be read. */
  mailSettings(projectId: string): Promise<MailSettings>;
  /** The address a sign-in mail may go to, or null for "do nothing". A non-null answer has taken the address's slot. */
  requestEligibility(request: { projectId: string; email: string | null; code: string | null }): Promise<string | null>;
  /** The address a recovery request's mail may go to and which mail it is, or null for "do nothing". A non-null answer has taken the address's slot. */
  recoveryEligibility(request: { projectId: string; email: string }): Promise<LinkEligibility | null>;
  /** Give back the slot the eligibility answer took. */
  release(slot: { projectId: string; address: string; code: string | null }): Promise<void>;
}

/** What an issue depends on beside {@link LinkIssueCore}: whom it is served for, and the question that decides it. */
export interface LinkIssueScope {
  /** The origin the link starts with. */
  origin: string;
  /** The mail settings. A rejection leaves the shipped texts. */
  settings(): Promise<MailSettings>;
  /** Whom a mail goes to and which mail it is, or null for "do nothing". A non-null answer has taken the address's slot. */
  settle(): Promise<LinkEligibility | null>;
  /** Give back the slot `settle` took. */
  release(recipient: LinkEligibility): Promise<void>;
}

/** What the requests have in common: in which locale the work is done, whose record says it ended, and the app the mailed link lands in. */
type IssueRequest = Pick<RequestRecoveryRequest, 'locale' | 'witness' | 'app'>;

/** The kind of mail a `mail` line names, by the mail and the app its link lands in. */
const MAIL_KINDS = {
  contestant: { 'sign-in': 'signIn', recovery: 'recovery' },
  admin: { 'sign-in': 'adminAppSignIn', recovery: 'adminAppRecovery' }
} as const;

/**
 * Issue a sign-in link for a parsed link request, if the deployment and the database both allow it.
 *
 * The order: (a) the sign-up check, (b) the locale, the confirm page URL and the redirect check, (c) the eligibility question, whose null answer ends the work silently, (d) the passwordless user, the token, the link, the mail, (e) on any failure in (d) the release of the slot, (f) on every path the completion of the request's witness, when it names one.
 *
 * @param request - The parsed `request-link` body
 * @param deps - Every effect, injected
 * @returns `'sent'` when a mail was handed to the transport, `'not-sent'` otherwise. Never rejects: a failure is logged by its name and code and is an outcome.
 */
export async function issueSignInLink(request: RequestLinkRequest, deps: LinkIssueDeps): Promise<LinkIssueOutcome> {
  const { projectId, email, code } = request;
  return issue({ ...request, app: 'contestant' }, deps, {
    origin: linkOrigin(deps, 'contestant'),
    settings: () => deps.mailSettings(projectId),
    settle: async () => eligibility(await deps.requestEligibility({ projectId, email, code }), 'sign-in'),
    release: ({ address }) => deps.release({ projectId, address, code })
  });
}

/**
 * Issue the mail a parsed recovery request earns, if the deployment and the database both allow it.
 *
 * The order is that of {@link issueSignInLink}, with the recovery question in the place of (c). For an answer of `recovery`, (d) is a recovery token minted for the account that exists, a link of the type `recovery` and the recovery mail, and no user is created. For an answer of `sign-in`, (d) is what a link request does. The slot is given back with the address alone: a recovery request names no code. Either link lands in the app the request was made in.
 *
 * @param request - The parsed `request-recovery` body
 * @param deps - Every effect, injected
 * @returns `'sent'` when a mail was handed to the transport, `'not-sent'` otherwise. Never rejects: a failure is logged by its name and code and is an outcome.
 */
export async function issueRecoveryLink(
  request: RequestRecoveryRequest,
  deps: LinkIssueDeps
): Promise<LinkIssueOutcome> {
  const { projectId, email, app } = request;
  return issue(request, deps, {
    origin: linkOrigin(deps, app),
    settings: () => deps.mailSettings(projectId),
    async settle() {
      const answer = await deps.recoveryEligibility({ projectId, email });
      return typeof answer === 'object' && answer !== null ? eligibility(answer.address, answer.mail) : null;
    },
    release: ({ address }) => deps.release({ projectId, address, code: null })
  });
}

/**
 * One issue from its first check to its witness, for whomever the scope serves.
 *
 * @param request - The locale as sent, the witness and the app the link lands in
 * @param core - The effects that do not depend on the scope, injected
 * @param scope - The origin, the mail settings, the eligibility question and its release
 * @returns `'sent'` when a mail was handed to the transport, `'not-sent'` otherwise. Never rejects: a failure is logged by its name and code and is an outcome.
 */
export async function issue(
  request: IssueRequest,
  core: LinkIssueCore,
  scope: LinkIssueScope
): Promise<LinkIssueOutcome> {
  let outcome: LinkIssueOutcome = 'not-sent';
  try {
    outcome = await attempt(request, core, scope);
  } catch (error) {
    say(core, 'the link issue ended before eligibility was settled; no link issued', describeFailure(error));
  } finally {
    if (request.witness !== null) {
      try {
        await core.completeWitness(request.witness, outcome);
      } catch (witnessError) {
        say(core, 'the completion witness could not be written', describeFailure(witnessError));
      }
    }
  }
  return outcome;
}

/** The steps up to and including the mail. Rejects only for a failure before a slot is known to be taken. */
async function attempt(request: IssueRequest, core: LinkIssueCore, scope: LinkIssueScope): Promise<LinkIssueOutcome> {
  if ((await core.signUpClosed()) !== true) {
    say(core, 'public sign-up is not disabled on this deployment; no link issued');
    return 'not-sent';
  }

  const { origin } = scope;
  const { app } = request;
  const settings = await mailSettingsOrEmpty(core, () => scope.settings());
  const locale = resolveMailLocale(request.locale, settings);
  if ((await core.redirectAdmitted(confirmPageUrl({ origin, locale }))) !== true) {
    say(core, 'the link origin is not admitted by the auth redirect allowlist; no link issued');
    return 'not-sent';
  }

  const recipient = await scope.settle();
  if (recipient === null) return 'not-sent';
  const { address, mail } = recipient;

  try {
    const link = await mintAccountLink(core, { origin, address, mail, locale, app });
    const rendered =
      mail === 'recovery' ? renderRecoveryMail(locale, link, settings) : renderSignInMail(locale, link, settings);
    await sendLogged(core, { mail: MAIL_KINDS[app][mail], locale }, () =>
      core.sendMail({ to: address, ...rendered }, settings)
    );
    return 'sent';
  } catch (error) {
    say(core, 'a link could not be issued or mailed; its slot is given back', describeFailure(error));
    try {
      await scope.release(recipient);
    } catch (releaseError) {
      say(core, 'the slot could not be given back', describeFailure(releaseError));
    }
    return 'not-sent';
  }
}

/** The codes a database call answers when the function it names does not exist: PostgREST's, when its schema cache holds no such function, and Postgres's own. */
const MISSING_FUNCTION_CODES: ReadonlyArray<string> = ['PGRST202', '42883'];

/**
 * Whether a database call failed because the function it names does not exist.
 *
 * @param error - What the call failed with, of any shape
 * @returns True only for an object whose own `code` is one of the missing-function codes
 */
export function isMissingFunction(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !Object.hasOwn(error, 'code')) return false;
  const { code } = error as { code?: unknown };
  return typeof code === 'string' && MISSING_FUNCTION_CODES.includes(code);
}
