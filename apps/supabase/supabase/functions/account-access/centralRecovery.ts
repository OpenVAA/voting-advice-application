/**
 * The Admin App recovery that names no project: a recovery the deployment serves, asked on the central host, where a page names no project.
 *
 * The order is that of a recovery request for a project (`linkIssue.ts`): the sign-up check, the locale and the redirect check, the eligibility question, the token, the mail, the release of a slot nothing was mailed for, and the completion witness. It differs in what a project would decide. The database answers whether the address holds an Admin App grant anywhere the deployment serves, which earns the recovery mail, or is only invited to one, which earns the sign-in mail; the link starts with the Admin App's origin and lands in the Admin App; the mail is the deployment's: the shipped texts in the request's locale, else `en`, sent with no project's settings, so from `SMTP_FROM` with the deployment's default contact as its Reply-To and no project's name.
 *
 * Every effect is a dependency passed in, so each path through the order is a unit test. The module has no Deno imports, no URL imports, no reference to the Deno global and no client.
 *
 * Every line of such a request carries `scope: "deployment"` and no `project`: {@link deploymentLog} writes them.
 */

import { describeFailure, say } from '../_shared/failureDetail.ts';
import {
  EMPTY_MAIL_SETTINGS,
  renderRecoveryMail,
  renderSignInMail,
  resolveMailLocale
} from '../_shared/mailTemplates.ts';
import { confirmPageUrl, mintAccountLink } from '../_shared/signInLink.ts';
import type { Log, LogFields } from '../_shared/failureDetail.ts';
import type { LinkEligibility } from '../_shared/linkEligibility.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSender } from '../_shared/mailTransport.ts';
import type { LinkMinter } from '../_shared/signInLink.ts';
import type { DeploymentRecoveryRequest } from './contract.ts';
import type { LinkIssueOutcome } from './linkIssue.ts';

/** Every effect of a deployment-scope recovery: the minting effects of {@link LinkMinter} and the rest. */
export interface CentralRecoveryDeps extends LinkMinter {
  /** The origin the Admin App is served on, where the link starts. */
  adminOrigin: string;
  /** Whether the served auth settings say public sign-up is disabled and addresses are confirmed by mail only. */
  signUpClosed(): Promise<boolean>;
  /** Whether the auth service admits the confirm page URL as a redirect target. */
  redirectAdmitted(confirmPageUrl: string): Promise<boolean>;
  /** The address a mail may go to and which mail it earns, or null for "do nothing". A non-null answer has taken the address's slots. */
  eligibility(email: string): Promise<LinkEligibility | null>;
  /** Give back the slot the eligibility answer took. */
  release(email: string): Promise<void>;
  /** Hand one mail to the transport, sent as the given sender. Resolves once the transport has accepted it. */
  sendMail(mail: OutgoingMail, sender: MailSender): Promise<void>;
  /** Record the outcome on a completion record the service role opened. Resolves without writing in a database that holds no witness. */
  completeWitness(id: string, outcome: LinkIssueOutcome): Promise<void>;
  /** Write one log line. It never receives an address, a token hash, a link or a request; only a `mail` line names the mail's locale. */
  log: Log;
}

/** The mail a `mail` line names, by the mail the address earned. */
const MAIL_KIND = { recovery: 'adminRecovery', 'sign-in': 'adminSignIn' } as const;

/** The shipped text of each mail. */
const RENDER = { recovery: renderRecoveryMail, 'sign-in': renderSignInMail } as const;

/**
 * Issue the mail a deployment-scope request earns, if the deployment and the database both allow it.
 *
 * The order: (a) the sign-up check, (b) the locale, the confirm page URL on the Admin App's origin and the redirect check, (c) the eligibility question, whose null answer ends the work silently, (d) the token, the link, the mail: the recovery mail for a holder of an Admin App grant, the sign-in mail for an invited address, (e) on any failure in (d) the release of the slot, (f) on every path the completion of the request's witness, when it names one. The sign-in mail creates the account of an invited address that has none, as it does for a project.
 *
 * @param request - The parsed deployment-scope recovery request
 * @param deps - Every effect, injected
 * @returns `'sent'` when a mail was handed to the transport, `'not-sent'` otherwise. Never rejects: a failure is logged by its name and code and is an outcome.
 */
export async function issueCentralRecoveryLink(
  request: DeploymentRecoveryRequest,
  deps: CentralRecoveryDeps
): Promise<LinkIssueOutcome> {
  let outcome: LinkIssueOutcome = 'not-sent';
  try {
    outcome = await attempt(request, deps);
  } catch (error) {
    say(deps, 'the link issue ended before eligibility was settled; no link issued', describeFailure(error));
  } finally {
    if (request.witness !== null) {
      try {
        await deps.completeWitness(request.witness, outcome);
      } catch (witnessError) {
        say(deps, 'the completion witness could not be written', describeFailure(witnessError));
      }
    }
  }
  return outcome;
}

/** The steps up to and including the mail. Rejects only for a failure before a slot is known to be taken. */
async function attempt(request: DeploymentRecoveryRequest, deps: CentralRecoveryDeps): Promise<LinkIssueOutcome> {
  if ((await deps.signUpClosed()) !== true) {
    say(deps, 'public sign-up is not disabled on this deployment; no link issued');
    return 'not-sent';
  }

  const locale = resolveMailLocale(request.locale);
  const origin = deps.adminOrigin;
  if ((await deps.redirectAdmitted(confirmPageUrl({ origin, locale }))) !== true) {
    say(deps, 'the admin origin is not admitted by the auth redirect allowlist; no link issued');
    return 'not-sent';
  }

  const answer = await deps.eligibility(request.email);
  if (answer === null) return 'not-sent';
  const { address, mail } = answer;
  const kind = MAIL_KIND[mail];

  try {
    const link = await mintAccountLink(deps, { origin, address, mail, locale, app: 'admin' });
    const rendered = RENDER[mail](locale, link);
    try {
      await deps.sendMail({ to: address, ...rendered }, EMPTY_MAIL_SETTINGS);
    } catch (error) {
      say(deps, 'mail', { event: 'mail', mail: kind, locale, outcome: 'failed' });
      throw error;
    }
    say(deps, 'mail', { event: 'mail', mail: kind, locale, outcome: 'sent' });
    return 'sent';
  } catch (error) {
    say(deps, 'a link could not be issued or mailed; its slot is given back', describeFailure(error));
    try {
      await deps.release(address);
    } catch (releaseError) {
      say(deps, 'the slot could not be given back', describeFailure(releaseError));
    }
    return 'not-sent';
  }
}

/** The rule a string member of a line is kept by: a short run of letters, digits and `_ . : -`, which an address cannot be. The same rule `_shared/failureDetail.ts`'s writer keeps members by. */
const SAFE_LOG_TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/;

/** The string members a line keeps, each only when it is a short token. */
const TOKEN_MEMBERS = ['event', 'operation', 'mail', 'locale', 'outcome', 'name', 'code', 'variable'] as const;

/**
 * The writer of every line of a deployment-scope request: one JSON object per line, `{ fn, msg, scope: 'deployment', ...fields }`, with no `project` whatever a call site passes.
 *
 * It keeps the members `_shared/failureDetail.ts`'s writer keeps by the same rule (each string member only when it is a short token, `status` only when it is an integer), which has no member for a scope.
 *
 * @param fn - The function's name, written as `fn` on every line
 * @param write - Writes one line; the function passes the console's error stream
 * @returns A logger for the deps and the `call` line of a deployment-scope request
 */
export function deploymentLog(fn: string, write: (line: string) => void): Log {
  return (message: string, fields?: LogFields) => {
    const line: Record<string, string | number> = { fn, msg: message, scope: 'deployment' };
    if (fields !== undefined) {
      for (const member of TOKEN_MEMBERS) {
        const value = fields[member];
        if (typeof value === 'string' && SAFE_LOG_TOKEN.test(value)) line[member] = value;
      }
      if (Number.isInteger(fields.status)) line.status = fields.status as number;
    }
    write(JSON.stringify(line));
  };
}
