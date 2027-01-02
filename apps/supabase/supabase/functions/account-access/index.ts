/**
 * Account-access Edge Function: the one endpoint an anonymous visitor meets the invitation model through, and the one that proves a typed address for an account an identity provider made.
 *
 * POST /functions/v1/account-access, JSON in and out. Every body carries `operation` and `project_id` (a uuid), but for two: `mail-admin-invitation` has none, and a `request-recovery` for the Admin App may omit it, and is then served as the deployment in host mode (below).
 *
 * - `check-code` with `code`: answers `{ status }`, one of `valid`, `used` and `unknown`.
 * - `request-link` with `email` and/or `code`, optionally `locale` and `witness`: answers `{ accepted: true }`, always, and does its work after the answer.
 * - `request-recovery` with `email`, optionally `locale`, `witness` and `app`: answers `{ accepted: true }`, always, and does its work after the answer. It mails a recovery link to an account that holds any global grant, an account grant on the project's account, or a grant on the project or one of its entities, the sign-in mail to an address that has only an invitation, and nothing to anyone else. A recovery mail creates no account; a sign-in mail creates the invited address's account, without a password, when it has none. `app` names the app the request was made in, from a closed set; the link of either mail then lands there. With `app: 'admin'` and no `project_id` it is a recovery for the deployment: it mails a recovery link to a confirmed address that holds an Admin App grant anywhere the deployment serves (a global or account admin grant, or a project admin or editor grant on a project not archived), the sign-in mail to an address that is only invited to administer a project that is not archived, and nothing to anyone else.
 * - `code-sign-in` with `code` and `password`: answers `{ result: 'signed-in', access_token, refresh_token }` or `{ result: 'invalid-credentials' }`.
 * - `confirm-address` with `email`, optionally `locale`, and the caller's own access token in `Authorization`: answers `{ result: 'sent' }`, `{ result: 'in-use' }`, `{ result: 'invited' }` or `{ result: 'refused' }`, or 401 `{ error: 'unauthenticated' }` without a token the auth service accepts. It does its work before it answers. For an account whose app metadata names an identity provider and whose address is still the placeholder, it takes the account's and the address's slot, asks the auth service for the two links of a change of address, verifies the current address's link itself and mails the typed address's link. The typed address becomes the account's only when that link is opened and is never written to the account; the one admin update that carries an address puts the account's own placeholder back when verifying the current address's link completed the change alone, which the auth service does only with its secure change of address off.
 * - `mail-admin-invitation` with `invitation_id`, optionally `locale`, no `project_id`, and the caller's own access token in `Authorization`: answers `{ result: 'sent' }`, `{ result: 'limited' }` when a limit holds the mail back for now, `{ result: 'inactive' }` while the account is suspended, or `{ result: 'refused' }`, or 401 `{ error: 'unauthenticated' }` without a token, after its work. It mails the invited address the page of the Admin App where a sign-in link is asked for; the link carries no token. `public.admin_invitation_mail_request`, asked with the caller's token, decides who may have which invitation mailed, and how often. The mail is the deployment's, as the project-less recovery's below, in both modes.
 *
 * Before any work of the three operations a browser calls anonymously, `check-code`, `request-link` and `request-recovery`, the caller's address from `cf-connecting-ip` takes a slot of the per-caller limit, one bucket per caller per project across the three, and for a recovery that names no project one central bucket per caller. A caller over the limit is answered HTTP 429 `{ error: 'too-many-requests' }` with `Retry-After`, the same for each of them, and a take that fails is answered 500 `{ error: 'internal' }`. The database trusts the address only on a deployment behind Cloudflare and otherwise admits every call. `code-sign-in`, `confirm-address` and `mail-admin-invitation` take no caller slot: the frontend server calls `code-sign-in`, so the address would be the server's, and the other two are answered only to a signed-in account.
 *
 * A `witness` names a completion record the service role opened, which the request's background work completes; it is a test instrument and is kept only on a request whose bearer is the function's own secret key. The record and its functions exist only in a database the test setup installed them in; where they are absent the request has no witness, and nothing is logged.
 *
 * Every mail is sent from SMTP_FROM's address under the project's display name, when it has one, with the project's explicit contact, else MAIL_REPLY_TO, as its Reply-To. Every mail carries the project's app name in its subject. The app name and the overrides of each mail's sentences come from the project's stored customisation, its translation overrides, read through `public.account_access_mail_settings`; a mail's locale is the request's when the project offers it, else the project's default locale, else `en`. A failed read sends the shipped texts. The html part of the sign-in and recovery mails also carries the project's branding from the same read, the branding of the project the mail is for in both modes: its light logo, by its public Storage URL on ASSETS_URL, and the link as a button in its light primary colour. The address-confirmation mail stays plain.
 *
 * No answer depends on whether an address, a code or an account exists, except the three words of the code check and the `in-use` and `invited` answers of `confirm-address`, which a signed-in caller gets about the address they typed for their own account, behind the account's and the address's slot.
 *
 * The function serves the projects `_shared/servedProjectEnv.ts` decides it serves, right after the body is parsed and before the caller slot: in single mode the deployment's one project, PUBLIC_PROJECT_ID; in host mode every project with a verified primary host. A request whose `project_id` names a project it does not serve is refused with the bad-request answer before any operation is read, and a mode it cannot read or a lookup that fails is answered the internal error.
 *
 * A recovery for the Admin App that names no project is decided by the mode alone, before any project is: in host mode it is served as the deployment, the request asked on the central host, where a page names no project; in single mode it is the bad-request answer, and in a mode the function cannot read the internal error, each before any slot is taken. Its link starts with ADMIN_ORIGIN and lands in the Admin App, and its mail is the deployment's: the shipped texts in the request's locale, else `en`, from SMTP_FROM, with MAIL_REPLY_TO as its Reply-To when it is set, and no project's name, customisation or branding. A request names no page, path or URL: a Contestant App link starts with the served project's origin (single mode: SITE_URL's; host mode: its primary host under SITE_URL's scheme and port), an Admin App link with the origin the Admin App is served on (single mode: SITE_URL's; host mode: ADMIN_ORIGIN), followed by the locale, the token and, for a recovery request that names an app from the closed set, the path the function takes for that app from its own constant map.
 *
 * Every line the function writes is one JSON object, but for the `[api-keys]` line of `_shared/apiKeys.ts`; every JSON line of a served request carries its project, each served request writes one `call` line with its operation and status, and each mail one `mail` line. The lines of a request served as the deployment carry `scope: "deployment"` and no project.
 *
 * Environment variables:
 * - PROJECT_RESOLUTION: the mode (optional; unset or `single` is single mode, `host` is host mode, any other value answers every request with the internal error)
 * - PUBLIC_PROJECT_ID: the project the function serves in single mode (required in single mode; an unset value answers every request with the internal error)
 * - ADMIN_ORIGIN: the origin of the central host an Admin App link starts with in host mode (required in host mode; an unset or malformed value answers every request with the internal error)
 * - SITE_URL: the browser-facing site origin, where every link starts in single mode and which gives a project host's origin its scheme and port in host mode (required in both modes, by every request that names a project; an unset value answers each of them with the internal error)
 * - ASSETS_URL: the browser-facing origin of the Supabase API, from which a mail client fetches the project's logo (with an unset value, or one that is not a bare http(s) origin, the sign-in and recovery mails carry no logo, and a log line names the variable)
 * - SMTP_HOST, SMTP_PORT, SMTP_FROM: the mail transport and the sender (required; an unset value means no link is issued and no account is made, and the log line names the variable)
 * - SMTP_USER, SMTP_PASS: transport credentials (optional; without them the transport is the local mail catcher's)
 * - MAIL_REPLY_TO: the deployment's default contact, the Reply-To of a mail whose project names no explicit contact (optional; unset, such a mail has no Reply-To)
 * - BOT_CHECK_SECRET: the bot check's secret, read through `_shared/botCheckEnv.ts` (optional; while it is set, `request-link` and `request-recovery` need a `bot_check_token` the provider accepts, and answer 422 `bot-check-failed` or 503 `bot-check-unavailable` without one)
 * - SUPABASE_URL: set by the platform
 * - SUPABASE_PUBLISHABLE_KEYS, SUPABASE_SECRET_KEYS: the platform's key dictionaries, read through `_shared/apiKeys.ts`, which reads the legacy SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY the platform also sets only when a dictionary holds no key at all
 * - FUNCTIONS_PUBLISHABLE_KEY_NAME, FUNCTIONS_SECRET_KEY_NAME: the entry of each key dictionary the function uses (required; an unset value throws ERR_ENV_UNCONFIGURED)
 */

import {
  callerTokenRefused,
  confirmAddress,
  identityProviderOf,
  isCompletedChange,
  isSingleConfirmation
} from './addressConfirmation.ts';
import { mailAdminInvitation } from './adminInvitationMail.ts';
import { botCheckRefusal } from './botCheckGate.ts';
import { callerAddress, retryAfterSeconds, takesCallerSlot } from './callerLimit.ts';
import { issueCentralRecoveryLink } from './centralRecovery.ts';
import {
  ACCEPTED_BODY,
  addressConfirmationAnswer,
  admitWitness,
  BAD_REQUEST_BODY,
  codeStatusBody,
  CORS_HEADERS,
  INTERNAL_ERROR_BODY,
  INVALID_CREDENTIALS_BODY,
  isCentralRecovery,
  METHOD_NOT_ALLOWED_BODY,
  parseAccountAccessRequest,
  signedInBody,
  TOO_MANY_REQUESTS_BODY,
  UNAUTHENTICATED_BODY
} from './contract.ts';
import { isMissingFunction, issueRecoveryLink, issueSignInLink } from './linkIssue.ts';
import { actionLinkToken } from '../_shared/actionLink.ts';
import { publishableKey, secretKey } from '../_shared/apiKeys.ts';
import { botCheck } from '../_shared/botCheckEnv.ts';
import { authServiceAccess, publishableClient, secretClient } from '../_shared/clients.ts';
import { jsonAnswer } from '../_shared/cors.ts';
import { AUTH_REQUEST_TIMEOUT_MS, createRedirectCheck, createSignUpCheck } from '../_shared/deploymentChecks.ts';
import { bindLog, describeFailure, makeLog } from '../_shared/failureDetail.ts';
import { bearerToken, isProgramToken } from '../_shared/guards.ts';
import { readLinkEligibility } from '../_shared/linkEligibility.ts';
import { linkMinter } from '../_shared/linkMinter.ts';
import { readAssetsOrigin } from '../_shared/mailBranding.ts';
import { mailCounter } from '../_shared/mailCount.ts';
import { requireSmtpTransport, sendMail } from '../_shared/mailer.ts';
import { fetchMailSettings } from '../_shared/mailSettings.ts';
import { isPlaceholderEmail } from '../_shared/placeholderEmail.ts';
import { projectResolution, readAdminOrigin, servedProject } from '../_shared/servedProjectEnv.ts';
import type { SupabaseClient } from '../_shared/clients.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { ServedProject, ServedProjectDecision } from '../_shared/servedProject.ts';
import type { AddressConfirmationDeps } from './addressConfirmation.ts';
import type { AdminInvitationMailDeps } from './adminInvitationMail.ts';
import type { CentralRecoveryDeps } from './centralRecovery.ts';
import type {
  AccountAccessRequest,
  AddressConfirmationOutcome,
  CentralRecoveryRequest,
  CheckCodeRequest,
  CodeSignInRequest,
  ConfirmAddressRequest,
  MailAdminInvitationRequest,
  RequestLinkRequest,
  RequestRecoveryRequest
} from './contract.ts';
import type { LinkIssueDeps } from './linkIssue.ts';

/** The background-task hook of the edge runtime: the promise is kept alive after the response has been returned. */
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

/** The function's logger. Only the lines before the served decision are written through it; a served request writes through it bound to its project. */
const log = makeLog('account-access');

/** The logger of a request served as the deployment: every line carries `scope: "deployment"` and no project. */
const deploymentScopeLog = bindLog(log, { scope: 'deployment' });

// A worker serves many requests, so these two outlive a request. Each remembers positive answers only and forgets one after its lifetime: a deployment whose sign-up is reopened stops being served links within a minute.
const signUpClosed = createSignUpCheck({ access: authServiceAccess });
const redirectAdmitted = createRedirectCheck({ access: authServiceAccess });

/** The handler of every request: the method, the body, the served project (or, for a recovery that names none, the mode), then the served request and its one `call` line. */
async function handleRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') return answer(METHOD_NOT_ALLOWED_BODY, 405);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return answer(BAD_REQUEST_BODY, 400);
  }
  const parsed = parseAccountAccessRequest(body);
  if (parsed === null) return answer(BAD_REQUEST_BODY, 400);
  if (parsed.operation === 'mail-admin-invitation') return serveAdminInvitationMail(req, parsed);
  // Before the served decision and the caller slot: a request without a passing token causes no work.
  const refused = await botCheckRefusal(botCheck(log), parsed, req.headers);
  if (refused) {
    // A check that could not be made writes its own line.
    if (refused.status === 422) log('the bot check refused a request');
    return answer(refused.body, refused.status);
  }
  if (isCentralRecovery(parsed)) return serveCentralRecovery(req, parsed);
  let served: ServedProjectDecision;
  try {
    served = await servedProject(parsed.projectId, secretClient());
  } catch (error) {
    log('the served project could not be decided; nothing served', describeFailure(error));
    return answer(INTERNAL_ERROR_BODY, 500);
  }
  if (!served.served) return answer(BAD_REQUEST_BODY, 400);
  const requestLog = bindLog(log, { project: served.projectId });
  const response = await serveRequest(req, parsed, served, requestLog);
  requestLog('call', { event: 'call', operation: parsed.operation, status: response.status });
  return response;
}

/** A request for a served project: the witness, the caller slot, the operation, and the answer of that operation. Every line it writes goes through `requestLog`. */
async function serveRequest(
  req: Request,
  parsed: AccountAccessRequest,
  served: ServedProject,
  requestLog: Log
): Promise<Response> {
  const authorization = req.headers.get('Authorization');
  let request: AccountAccessRequest;
  // Reading the secret key throws on a deployment whose key is not configured; that is answered like a failed take.
  try {
    // A completion witness is a test instrument, kept only on a request whose bearer is the function's own secret key.
    request = admitWitness(parsed, authorization, secretKey);
    // The take comes before the work of every operation it limits, so that a refused caller causes no work and every one of them answers alike.
    if (takesCallerSlot(request.operation)) {
      const { data: retryAfter, error } = await secretClient().rpc('access_caller_take', {
        p_project_id: request.projectId,
        p_address: callerAddress(req.headers)
      });
      if (error) {
        requestLog('the caller limit could not be read', describeFailure(error));
        return answer(INTERNAL_ERROR_BODY, 500);
      }
      const seconds = retryAfterSeconds(retryAfter);
      if (seconds !== null) return tooManyRequests(seconds);
    }
  } catch (error) {
    requestLog('the caller limit could not be read', describeFailure(error));
    return answer(INTERNAL_ERROR_BODY, 500);
  }

  if (request.operation === 'request-link') {
    // The answer is built before any work and returned without waiting for any of it, so neither its body nor its timing says anything about the address or the code.
    const accepted = answer(ACCEPTED_BODY, 200);
    EdgeRuntime.waitUntil(issueInBackground(request, served, requestLog));
    return accepted;
  }

  if (request.operation === 'request-recovery') {
    // The same answer as a link request, built before any work and returned without waiting for any of it: its status, its body and its timing say nothing about the address, and what the database or the auth service said of it stays in the background work.
    const accepted = answer(ACCEPTED_BODY, 200);
    EdgeRuntime.waitUntil(issueRecoveryInBackground(request, served, requestLog));
    return accepted;
  }

  if (request.operation === 'code-sign-in') return codeSignIn(request, requestLog);

  if (request.operation === 'confirm-address') {
    // The caller is the account their own access token names. The body names no user.
    return answerAddressConfirmation(request, bearerToken(authorization), served, requestLog);
  }

  try {
    return await checkCode(request, requestLog);
  } catch (error) {
    requestLog('the code check failed', describeFailure(error));
    return answer(INTERNAL_ERROR_BODY, 500);
  }
}

/** A recovery for the Admin App that names no project: served as the deployment in host mode, the bad-request answer in single mode and the internal error in an unusable one, each decided before any work. A served one writes its one `call` line. */
async function serveCentralRecovery(req: Request, parsed: CentralRecoveryRequest): Promise<Response> {
  const mode = projectResolution();
  if (mode.mode === 'unusable') {
    deploymentScopeLog('the project mode is unusable; nothing served', { variable: mode.variable });
    return answer(INTERNAL_ERROR_BODY, 500);
  }
  if (mode.mode !== 'host') return answer(BAD_REQUEST_BODY, 400);
  const response = await answerCentralRecovery(req, parsed, mode.adminOrigin);
  deploymentScopeLog('call', { event: 'call', operation: parsed.operation, status: response.status });
  return response;
}

/** A recovery served as the deployment: the witness, the central caller slot, and the answer of every recovery request. */
async function answerCentralRecovery(
  req: Request,
  parsed: CentralRecoveryRequest,
  adminOrigin: string
): Promise<Response> {
  let request: CentralRecoveryRequest;
  // Reading the secret key throws on a deployment whose key is not configured; that is answered like a failed take.
  try {
    request = admitWitness(parsed, req.headers.get('Authorization'), secretKey);
    const { data: retryAfter, error } = await secretClient().rpc('access_caller_take_central', {
      p_address: callerAddress(req.headers)
    });
    if (error) {
      deploymentScopeLog('the caller limit could not be read', describeFailure(error));
      return answer(INTERNAL_ERROR_BODY, 500);
    }
    const seconds = retryAfterSeconds(retryAfter);
    if (seconds !== null) return tooManyRequests(seconds);
  } catch (error) {
    deploymentScopeLog('the caller limit could not be read', describeFailure(error));
    return answer(INTERNAL_ERROR_BODY, 500);
  }
  // The answer of a recovery that names a project, built before any work and returned without waiting for any of it.
  const accepted = answer(ACCEPTED_BODY, 200);
  EdgeRuntime.waitUntil(issueCentralRecoveryInBackground(request, adminOrigin));
  return accepted;
}

/** The mail of an invitation to the Admin App: refused without a token, else answered after its work. Every request writes its one `call` line. */
async function serveAdminInvitationMail(req: Request, parsed: MailAdminInvitationRequest): Promise<Response> {
  const token = bearerToken(req.headers.get('Authorization'));
  let response: Response;
  try {
    response =
      token === null
        ? answer(UNAUTHENTICATED_BODY, 401)
        : answer({ result: await mailAdminInvitation(parsed, adminInvitationMailDeps(token)) }, 200);
  } catch (error) {
    deploymentScopeLog('the invitation mail could not start; nothing mailed', describeFailure(error));
    response = answer(INTERNAL_ERROR_BODY, 500);
  }
  deploymentScopeLog('call', { event: 'call', operation: parsed.operation, status: response.status });
  return response;
}

/** The effects of one invitation mail. The invitation is asked for with the caller's own token, so the database decides as for the caller. */
function adminInvitationMailDeps(token: string): AdminInvitationMailDeps {
  configuredMailTransport();
  const caller = publishableClient({ global: { headers: { Authorization: `Bearer ${token}` } } });

  return {
    adminOrigin: readAdminOrigin(),

    async invitation(invitationId) {
      const { data, error } = await caller.rpc('admin_invitation_mail_request', { p_invitation_id: invitationId });
      if (error) throw error;
      return data;
    },

    sendMail,

    countMail: (mail, outcome) => mailCounter(secretClient(), null)(mail, outcome),

    log: deploymentScopeLog
  };
}

/** A JSON answer with the CORS headers. */
function answer(body: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
  return jsonAnswer(body, status, { ...CORS_HEADERS, ...extraHeaders });
}

/** The answer to a caller over the per-caller limit, with the seconds until its window ends. */
function tooManyRequests(seconds: number): Response {
  return answer(TOO_MANY_REQUESTS_BODY, 429, { 'Retry-After': String(seconds) });
}

/** The whole work of a link request. The handler does not wait for it, and it never rejects: a deployment whose configuration is incomplete logs that and issues nothing. */
async function issueInBackground(request: RequestLinkRequest, served: ServedProject, requestLog: Log): Promise<void> {
  try {
    await issueSignInLink(request, linkIssueDeps(served, requestLog));
  } catch (error) {
    requestLog('the link issue could not start; no link issued', describeFailure(error));
  }
}

/** The whole work of a recovery request. The handler does not wait for it, and it never rejects: a deployment whose configuration is incomplete logs that and issues nothing. */
async function issueRecoveryInBackground(
  request: RequestRecoveryRequest,
  served: ServedProject,
  requestLog: Log
): Promise<void> {
  try {
    await issueRecoveryLink(request, linkIssueDeps(served, requestLog));
  } catch (error) {
    requestLog('the recovery issue could not start; no link issued', describeFailure(error));
  }
}

/** The whole work of a recovery served as the deployment. The handler does not wait for it, and it never rejects: a deployment whose configuration is incomplete logs that and issues nothing. */
async function issueCentralRecoveryInBackground(request: CentralRecoveryRequest, adminOrigin: string): Promise<void> {
  try {
    await issueCentralRecoveryLink(request, centralRecoveryDeps(adminOrigin));
  } catch (error) {
    deploymentScopeLog('the recovery issue could not start; no link issued', describeFailure(error));
  }
}

/**
 * Every failure of this operation is the one invalid-credentials answer, and the claimant's address never leaves the function.
 *
 * THE SIGN-IN BUDGET IS DEPLOYMENT-WIDE. The auth service counts requests for tokens (`rate_limit_token_refresh`) by the caller's address, and every code sign-in reaches it from this function's address, so all claimants of the deployment share one budget. The frontend server calls this operation, but anyone can, and the request carries no server credential, so a visitor address it named could not be trusted. The per-code budget of `invitation_code_claimant_email` bounds the guesses against one code, not the shared budget.
 *
 * TODO: Have the frontend server present a derived credential and the visitor's address here, as it does for `password-sign-in`, and forward that address to the auth service: one claimant sending wrong passwords with a few used codes can exhaust the shared budget for every other claimant.
 */
async function codeSignIn(request: CodeSignInRequest, requestLog: Log): Promise<Response> {
  try {
    const { data: claimant, error: lookupError } = await secretClient().rpc('invitation_code_claimant_email', {
      p_project_id: request.projectId,
      p_code: request.code
    });
    if (lookupError) {
      requestLog('the claimant look-up failed', describeFailure(lookupError));
      return answer(INVALID_CREDENTIALS_BODY, 200);
    }
    if (typeof claimant !== 'string' || claimant === '') return answer(INVALID_CREDENTIALS_BODY, 200);

    // The secret key, because the auth service skips its bot check for a request made with one, and a code sign-in carries no token. The auth service checks the password as for any sign-in. The client is this request's own, since a signed-in client acts as its user.
    const signInClient = secretClient();
    const { data: signedIn, error: signInError } = await signInClient.auth.signInWithPassword({
      email: claimant,
      password: request.password
    });
    const session = signInError ? null : signedIn.session;
    if (!session) return answer(INVALID_CREDENTIALS_BODY, 200);

    return answer(signedInBody(session), 200);
  } catch (error) {
    requestLog('the code sign-in failed', describeFailure(error));
    return answer(INVALID_CREDENTIALS_BODY, 200);
  }
}

/** The answer of an address confirmation, given after its work. A deployment whose configuration is incomplete logs that and answers the refusal. */
async function answerAddressConfirmation(
  request: ConfirmAddressRequest,
  callerToken: string | null,
  served: ServedProject,
  requestLog: Log
): Promise<Response> {
  let outcome: AddressConfirmationOutcome = 'refused';
  try {
    outcome = await confirmAddress(request, callerToken, addressConfirmationDeps(served, requestLog));
  } catch (error) {
    requestLog('the address confirmation could not start; nothing changed', describeFailure(error));
  }
  const { status, body } = addressConfirmationAnswer(outcome);
  return answer(body, status);
}

/** The answer of a code check: one of the three words, or the internal error when the database cannot answer. */
async function checkCode(request: CheckCodeRequest, requestLog: Log): Promise<Response> {
  const { data, error } = await secretClient().rpc('invitation_code_status', {
    p_project_id: request.projectId,
    p_code: request.code
  });
  if (error) {
    requestLog('the code check failed', describeFailure(error));
    return answer(INTERNAL_ERROR_BODY, 500);
  }
  return answer(codeStatusBody(data), 200);
}

/** The effects of one link issue for a served project, each wired to the database, the auth service or the mail transport. */
function linkIssueDeps(served: ServedProject, requestLog: Log): LinkIssueDeps {
  configuredMailTransport();
  const assetsOrigin = configuredAssetsOrigin(requestLog);
  const admin = secretClient();

  return {
    origin: served.origin,
    adminOrigin: served.adminOrigin,

    signUpClosed,

    mailSettings: (projectId) => fetchMailSettings(admin, projectId, assetsOrigin),

    redirectAdmitted,

    async requestEligibility({ projectId, email, code }) {
      // The argument names are the SQL function's parameter names: PostgREST resolves a function by its named arguments.
      const { data, error } = await admin.rpc('invitation_link_request', {
        p_project_id: projectId,
        p_email: email,
        p_code: code
      });
      if (error) throw error;
      return typeof data === 'string' && data !== '' ? data : null;
    },

    async recoveryEligibility({ projectId, email }) {
      const { data, error } = await admin.rpc('recovery_link_request', {
        p_project_id: projectId,
        p_email: email
      });
      if (error) throw error;
      return readLinkEligibility(data);
    },

    ...linkMinter(admin),

    sendMail,

    async release({ projectId, address, code }) {
      const { error } = await admin.rpc('invitation_link_release', {
        p_project_id: projectId,
        p_email: address,
        p_code: code
      });
      if (error) throw error;
    },

    async completeWitness(id, outcome) {
      const { error } = await admin.rpc('invitation_link_witness', { p_id: id, p_outcome: outcome });
      // A database the test setup did not install the witness in has no witness to complete.
      if (error && !isMissingFunction(error)) throw error;
    },

    countMail: mailCounter(admin, served.projectId),

    log: requestLog
  };
}

/** The effects of one recovery served as the deployment, each wired to the database, the auth service or the mail transport. */
function centralRecoveryDeps(adminOrigin: string): CentralRecoveryDeps {
  configuredMailTransport();
  const admin = secretClient();

  return {
    adminOrigin,

    signUpClosed,

    redirectAdmitted,

    async eligibility(email) {
      const { data, error } = await admin.rpc('admin_recovery_link_request', { p_email: email });
      if (error) throw error;
      return readLinkEligibility(data);
    },

    ...linkMinter(admin),

    sendMail,

    async release(email) {
      const { error } = await admin.rpc('admin_recovery_link_release', { p_email: email });
      if (error) throw error;
    },

    async completeWitness(id, outcome) {
      const { error } = await admin.rpc('invitation_link_witness', { p_id: id, p_outcome: outcome });
      // A database the test setup did not install the witness in has no witness to complete.
      if (error && !isMissingFunction(error)) throw error;
    },

    countMail: mailCounter(admin, null),

    log: deploymentScopeLog
  };
}

/**
 * The effects of one address confirmation for a served project, each wired to the auth service, the database or the mail transport.
 *
 * The caller is read with the publishable key. The service-role client is made by the first effect that needs it, and `confirmAddress` asks for none before the caller's token is accepted.
 */
function addressConfirmationDeps(served: ServedProject, requestLog: Log): AddressConfirmationDeps {
  configuredMailTransport();
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  let adminClient: SupabaseClient | null = null;
  function admin() {
    return (adminClient ??= secretClient());
  }

  return {
    origin: served.origin,

    async callerAccount(token) {
      // A program acts for its user in project content only, never on the user's account.
      if (isProgramToken(token)) return null;
      const visitor = publishableClient();
      const { data, error } = await visitor.auth.getUser(token);
      if (error) {
        if (callerTokenRefused(error)) return null;
        throw error;
      }
      return {
        id: data.user.id,
        email: data.user.email ?? null,
        identityProvider: identityProviderOf(data.user.app_metadata)
      };
    },

    mailSettings: (projectId) => fetchMailSettings(admin(), projectId),

    async takeSlot({ projectId, userId, email }) {
      const { data, error } = await admin().rpc('email_confirmation_request', {
        p_project_id: projectId,
        p_user_id: userId,
        p_email: email
      });
      if (error) throw error;
      return data === true;
    },

    async releaseSlot({ email }) {
      const { error } = await admin().rpc('email_confirmation_release', { p_email: email });
      if (error) throw error;
    },

    async emailInvitationHold({ projectId, email }) {
      const { data, error } = await admin().rpc('email_invitation_hold', {
        p_project_id: projectId,
        p_email: email
      });
      if (error) throw error;
      if (data !== 'allowed' && data !== 'held' && data !== 'none') {
        throw new Error('The invitation-hold check answered none of allowed, held and none.');
      }
      return data;
    },

    async generateEmailChange(kind, { currentEmail, newEmail }) {
      // Neither call sends a mail or changes the account's address: each stores a token and the pending address.
      const type = kind === 'current' ? 'email_change_current' : 'email_change_new';
      const { data, error } = await admin().auth.admin.generateLink({ type, email: currentEmail, newEmail });
      if (error) {
        if (error.code === 'email_exists') return 'email-exists';
        throw error;
      }
      return {
        hashedToken: data.properties.hashed_token,
        actionLinkToken: actionLinkToken(data.properties.action_link)
      };
    },

    async verifyCurrent(tokenHash) {
      const response = await fetch(`${supabaseUrl}/auth/v1/verify`, {
        method: 'POST',
        headers: { apikey: publishableKey(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'email_change', token_hash: tokenHash }),
        signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS)
      });
      const verified = await response.json().catch(() => null);
      if (isCompletedChange(response.status, verified)) return 'completed';
      if (!isSingleConfirmation(response.status, verified)) {
        throw new Error('The current address was not confirmed alone.');
      }
      return 'confirmed';
    },

    async restoreAddress({ userId, email }) {
      // The one admin update of this function that carries an address, and the address is the account's own placeholder, never one a caller typed.
      if (!isPlaceholderEmail(email)) throw new Error('Only a placeholder address is put back.');
      const { error } = await admin().auth.admin.updateUserById(userId, { email, email_confirm: true });
      if (error) throw error;
    },

    sendMail,

    countMail: (mail, outcome) => mailCounter(admin(), served.projectId)(mail, outcome),

    log: requestLog
  };
}

/** The browser-facing origin of the Supabase API, on which a mailed logo's URL is built, or null when none is configured. It comes from configuration only, and is one for every project the deployment serves. */
function configuredAssetsOrigin(requestLog: Log): string | null {
  return readAssetsOrigin(Deno.env.get('ASSETS_URL'), requestLog);
}

/** Throws naming the first of `SMTP_HOST`, `SMTP_PORT` and `SMTP_FROM` that is unset, so a flow that cannot mail makes no account and mints no token. */
function configuredMailTransport(): void {
  requireSmtpTransport();
}

Deno.serve(handleRequest);
