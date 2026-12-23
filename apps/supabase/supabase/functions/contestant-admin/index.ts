/**
 * Contestant-admin Edge Function: the one privileged path the Admin App uses for contestant accounts, the auth users and the private identity values.
 *
 * POST /functions/v1/contestant-admin, JSON in and out, with the caller's own access token in `Authorization`. The body is one of the seven operations of `contract.ts`: `list`, `account`, `reveal`, `change-address`, `send-link`, `copy-link` and `notify`. Every operation carries `operation` and `project_id`, and every one but `notify` an `entity_type`; `notify` is `{ operation, project_id, batch_id }` and mails the outcomes of the caller's own resolution batch that no mail has carried yet. A request is answered `{ ok: true, result }` or `{ ok: false, refused }` with status 200, or a fixed error: 400 `bad-request`, 401 `unauthenticated`, 403 `forbidden`, 405 `method-not-allowed`, 500 `internal`.
 *
 * THE GATE COMES BEFORE THE SERVICE ROLE. The order is: the method, the body, the token, the caller verified by the auth service, and the caller's `project.edit_entities` on the named project asked of the database through the caller's own client. Only then is the service-role client made, and with it the served-project decision of `_shared/servedProjectEnv.ts` (single mode: the deployment's one project, PUBLIC_PROJECT_ID; host mode: every project with a verified primary host): an unserved project is answered `bad-request`, with one exception: in host mode a project that is not archived but has no verified primary host is served every operation that builds no link, all but `send-link` and `copy-link`. The decision comes after the authority check, so an unauthenticated caller learns nothing about which projects are served. `notify` passes the same gate, `project.edit_entities`, and its claim (`admin_request_notice_claim`) then limits it to the notices of the batch that the verified caller decided. The actor every audited call records is the verified caller; the body names none.
 *
 * Every link this function mails or returns is a Contestant App link and starts with the served project's origin (single mode: SITE_URL's; host mode: its primary host under SITE_URL's scheme and port). Every mail is sent from SMTP_FROM's address under the project's display name, when it has one, with the project's explicit contact, else MAIL_REPLY_TO, as its Reply-To. Every line the function writes is one JSON object; every line of a served request carries its project, each served request writes one `call` line and each send one `mail` line.
 *
 * The gateway verifies the caller's token before the function runs (`verify_jwt` at its default), as for send-email.
 *
 * Environment variables:
 * - PROJECT_RESOLUTION, PUBLIC_PROJECT_ID, ADMIN_ORIGIN, SITE_URL: read by the served-project decision (`_shared/servedProjectEnv.ts`); a mode it cannot read, or an unset SITE_URL, answers every authorised request with the internal error
 * - SMTP_HOST, SMTP_PORT, SMTP_FROM: the mail transport and the sender (required to mail); SMTP_USER, SMTP_PASS optional
 * - MAIL_REPLY_TO: the deployment's default contact (optional)
 * - IDENTITY_MATCH_MASK: how identifiers are masked (optional; an unset or malformed value is the default mask)
 * - SUPABASE_URL and the platform's key dictionaries, set by the platform and read through `_shared/clients.ts`
 */

import { CONTESTANT_ADMIN_ERROR_STATUS, parseContestantAdminRequest } from './contract.ts';
import { contestantAdminDeps, log } from './deps.ts';
import { runContestantAdminOperation } from './operations.ts';
import { callerMayOnProject } from '../_shared/callerAuthority.ts';
import { publishableClient, secretClient } from '../_shared/clients.ts';
import { BASE_CORS_HEADERS, jsonAnswer } from '../_shared/cors.ts';
import { bindLog, describeFailure } from '../_shared/failureDetail.ts';
import { hostlessProject, servedProject } from '../_shared/servedProjectEnv.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { ContestantAdminError, ContestantAdminRequest } from './contract.ts';
import type { AdminClient, ContestantAdminProject } from './deps.ts';

/** The handler of every request: the method, the body, the caller and the caller's authority, the served project, then the operation and its one `call` line. */
async function handleRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers: BASE_CORS_HEADERS });
  if (req.method !== 'POST') return refuse('method-not-allowed');

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return refuse('bad-request');
    }
    const parsed = parseContestantAdminRequest(body);
    if (!parsed.ok) return refuse('bad-request');
    const { request } = parsed;

    const authorization = req.headers.get('Authorization');
    if (!authorization) return refuse('unauthenticated');

    const callerClient = publishableClient({ global: { headers: { Authorization: authorization } } });
    const {
      data: { user: callerUser },
      error: userError
    } = await callerClient.auth.getUser();
    if (userError || !callerUser) return refuse('unauthenticated');

    // The database decides, through the caller's own token: `user_can` holds the reach rules no copy here could.
    if (!(await callerMayOnProject(callerClient, request.projectId, 'project.edit_entities')))
      return refuse('forbidden');

    const admin = secretClient();
    // Decided after the authority gate, so an unauthenticated caller cannot learn which projects the deployment serves.
    let project: ContestantAdminProject | null;
    try {
      project = await projectFor(request, admin);
    } catch (error) {
      log('the served project could not be decided; nothing served', describeFailure(error));
      return refuse('internal');
    }
    if (project === null) return refuse('bad-request');
    const requestLog = bindLog(log, { project: project.projectId });
    const response = await serveOperation(request, callerUser.id, admin, project, requestLog);
    requestLog('call', { event: 'call', operation: request.operation, status: response.status });
    return response;
  } catch (error) {
    log('the request failed', describeFailure(error));
    return refuse('internal');
  }
}

/** The project a request is served for, or null when it is not served: a project with no verified primary host has no origin a link could start with, so it is served only the operations that build none. */
async function projectFor(request: ContestantAdminRequest, admin: AdminClient): Promise<ContestantAdminProject | null> {
  const served = await servedProject(request.projectId, admin);
  if (served.served) return served;
  if (request.operation === 'send-link' || request.operation === 'copy-link') return null;
  return hostlessProject(request.projectId, admin);
}

/** The operation of a request for a served project, with the verified caller as its actor. Every line it writes goes through `requestLog`. */
async function serveOperation(
  request: ContestantAdminRequest,
  actorId: string,
  admin: AdminClient,
  project: ContestantAdminProject,
  requestLog: Log
): Promise<Response> {
  try {
    const outcome = await runContestantAdminOperation(
      request,
      actorId,
      contestantAdminDeps(admin, project, requestLog)
    );
    if ('error' in outcome) return refuse(outcome.error);
    return jsonAnswer(outcome, 200);
  } catch (error) {
    requestLog('the request failed', describeFailure(error));
    return refuse('internal');
  }
}

/** A fixed error, with its status. */
function refuse(error: ContestantAdminError): Response {
  return jsonAnswer({ error }, CONTESTANT_ADMIN_ERROR_STATUS[error]);
}

Deno.serve(handleRequest);
