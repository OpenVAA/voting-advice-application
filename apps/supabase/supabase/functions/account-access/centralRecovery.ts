/**
 * The Admin App recovery that names no project: a recovery the deployment serves, asked on the central host, where a page names no project.
 *
 * It is issued by the one link issue of `linkIssue.ts`, in the order written there. It differs in what a project would decide. The database answers whether the address holds an Admin App grant anywhere the deployment serves, which earns the recovery mail, or is only invited to one, which earns the sign-in mail; the link starts with the Admin App's origin and lands in the Admin App; the mail is the deployment's: the shipped texts in the request's locale, else `en`, sent with no project's settings, so from `SMTP_FROM` with the deployment's default contact as its Reply-To and no project's name.
 *
 * Every effect is a dependency passed in. The module has no Deno imports, no URL imports, no reference to the Deno global and no client.
 *
 * Every line of such a request carries `scope: "deployment"` and no `project`: the handler passes a logger bound to that scope.
 */

import { issue } from './linkIssue.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import type { LinkEligibility } from '../_shared/linkEligibility.ts';
import type { CentralRecoveryRequest } from './contract.ts';
import type { LinkIssueCore, LinkIssueOutcome } from './linkIssue.ts';

/** Every effect of a central recovery. */
export interface CentralRecoveryDeps extends LinkIssueCore {
  /** The origin the Admin App is served on, where the link starts. */
  adminOrigin: string;
  /** The address a mail may go to and which mail it earns, or null for "do nothing". A non-null answer has taken the address's slots. */
  eligibility(email: string): Promise<LinkEligibility | null>;
  /** Give back the slot the eligibility answer took. */
  release(email: string): Promise<void>;
}

/**
 * Issue the mail a central recovery request earns, if the deployment and the database both allow it: the recovery mail for a holder of an Admin App grant, the sign-in mail for an invited address, whose account is created when it has none.
 *
 * @param request - The parsed recovery request that names no project
 * @param deps - Every effect, injected
 * @returns `'sent'` when a mail was handed to the transport, `'not-sent'` otherwise. Never rejects: a failure is logged by its name and code and is an outcome.
 */
export async function issueCentralRecoveryLink(
  request: CentralRecoveryRequest,
  deps: CentralRecoveryDeps
): Promise<LinkIssueOutcome> {
  return issue(request, deps, {
    origin: deps.adminOrigin,
    settings: async () => EMPTY_MAIL_SETTINGS,
    settle: () => deps.eligibility(request.email),
    release: ({ address }) => deps.release(address)
  });
}
