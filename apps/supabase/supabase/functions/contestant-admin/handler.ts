/**
 * The request handler of contestant-admin, which `index.ts` serves.
 *
 * THE GATE COMES BEFORE THE SERVICE ROLE. The order is: the method, the body, the token, the caller verified by the auth service, and the caller's `project.edit_entities` on the named project asked of the database through the caller's own client. Only then is the service-role client made, and with it the served-project decision of `_shared/servedProjectEnv.ts` (single mode: the deployment's one project, PUBLIC_PROJECT_ID; host mode: every project with a verified primary host): an unserved project is answered `bad-request`, with one exception: in host mode a project that is not archived but has no verified primary host is served every operation that builds no link, all but `send-link`, `copy-link`, `announce` and those of a mailing. The decision comes after the authority check, so an unauthenticated caller learns nothing about which projects are served. `notify` passes the same gate, `project.edit_entities`, and its claim (`admin_request_notice_claim`) then limits it to the notices of the batch that the verified caller decided. The actor every audited call records is the verified caller; the body names none.
 *
 * The module names no runtime global, so vitest can import it with the clients and the mailer replaced.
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
import type { ContestantAdminError, ContestantAdminOperation, ContestantAdminRequest } from './contract.ts';
import type { AdminClient, ContestantAdminProject } from './deps.ts';

/**
 * Handle one request: the method, the body, the caller and the caller's authority, the served project, then the operation and its one `call` line.
 *
 * @param req - The request as the runtime hands it over
 * @returns The answer to the operation, or a fixed error; it never rejects
 */
export async function handleRequest(req: Request): Promise<Response> {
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

/** The operations whose answer or mail holds a link of the project's origin. */
const LINK_OPERATIONS: ReadonlyArray<ContestantAdminOperation> = [
  'send-link',
  'copy-link',
  'announce',
  'mailing-preview',
  'mailing-test',
  'mailing-start'
];

/** The project a request is served for, or null when it is not served: a project with no verified primary host has no origin a link could start with, so it is served only the operations that build none. */
async function projectFor(request: ContestantAdminRequest, admin: AdminClient): Promise<ContestantAdminProject | null> {
  const served = await servedProject(request.projectId, admin);
  if (served.served) return served;
  if (LINK_OPERATIONS.includes(request.operation)) return null;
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
