/**
 * Contestant-admin Edge Function: the one privileged path the Admin App uses for contestant accounts, the auth users and the private identity values.
 *
 * POST /functions/v1/contestant-admin, JSON in and out, with the caller's own access token in `Authorization`. The body is one of the seven operations of `contract.ts`: `list`, `account`, `reveal`, `change-address`, `send-link`, `copy-link` and `notify`. Every operation carries `operation` and `project_id`, and every one but `notify` an `entity_type`; `notify` is `{ operation, project_id, batch_id }` and mails the outcomes of the caller's own resolution batch that no mail has carried yet. A request is answered `{ ok: true, result }` or `{ ok: false, refused }` with status 200, or a fixed error: 400 `bad-request`, 401 `unauthenticated`, 403 `forbidden`, 405 `method-not-allowed`, 500 `internal`.
 *
 * THE GATE COMES BEFORE THE SERVICE ROLE. The order is: the method, the body, the token, the caller verified by the auth service, the caller's `project.edit_entities` on the named project asked of the database through the caller's own client, and the named project being the deployment's. Only then is the service-role client made. `notify` passes the same gate, `project.edit_entities`, and its claim (`admin_request_notice_claim`) then limits it to the notices of the batch that the verified caller decided. The actor every audited call records is the verified caller; the body names none.
 *
 * The gateway verifies the caller's token before the function runs (`verify_jwt` at its default), as for send-email.
 *
 * Environment variables:
 * - PUBLIC_PROJECT_ID: the project the function serves (required; an unset value answers the internal error)
 * - SITE_URL: the browser-facing site origin links point at (required)
 * - SMTP_HOST, SMTP_PORT, SMTP_FROM: the mail transport and the sender (required to mail); SMTP_USER, SMTP_PASS optional
 * - IDENTITY_MATCH_MASK: how identifiers are masked (optional; an unset or malformed value is the default mask)
 * - SUPABASE_URL and the platform's key dictionaries, set by the platform and read through `_shared/apiKeys.ts`
 */

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { CONTESTANT_ADMIN_ERROR_STATUS, parseContestantAdminRequest } from './contract.ts';
import { contestantAdminDeps, createServiceClient, log } from './deps.ts';
import { runContestantAdminOperation } from './operations.ts';
import { publishableKey, secretKey } from '../_shared/apiKeys.ts';
import { callerMayOnProject } from '../_shared/callerAuthority.ts';
import { BASE_CORS_HEADERS, jsonAnswer } from '../_shared/cors.ts';
import { isDeploymentProject } from '../_shared/deploymentProject.ts';
import { requireEnv } from '../_shared/envConfig.ts';
import { describeFailure } from '../_shared/failureDetail.ts';
import type { ContestantAdminError } from './contract.ts';

/** The handler of every request: the method, the body, the caller and the caller's authority, the deployment's project, and the operation. */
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

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const callerClient = createClient(supabaseUrl, publishableKey(), {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const {
      data: { user: callerUser },
      error: userError
    } = await callerClient.auth.getUser();
    if (userError || !callerUser) return refuse('unauthenticated');

    // The database decides, through the caller's own token: `user_can` holds the reach rules no copy here could.
    if (!(await callerMayOnProject(callerClient, request.projectId, 'project.edit_entities')))
      return refuse('forbidden');

    // Checked after the authority gate, so an unauthenticated caller cannot learn which project the deployment serves.
    const configuredProjectId = requireEnv('PUBLIC_PROJECT_ID', Deno.env.get('PUBLIC_PROJECT_ID')?.trim());
    if (!isDeploymentProject(request.projectId, configuredProjectId)) return refuse('bad-request');

    const admin = createServiceClient(supabaseUrl, secretKey());
    const outcome = await runContestantAdminOperation(request, callerUser.id, contestantAdminDeps(admin));
    if ('error' in outcome) return refuse(outcome.error);
    return jsonAnswer(outcome, 200);
  } catch (error) {
    log('the request failed', describeFailure(error));
    return refuse('internal');
  }
}

/** A fixed error, with its status. */
function refuse(error: ContestantAdminError): Response {
  return jsonAnswer({ error }, CONTESTANT_ADMIN_ERROR_STATUS[error]);
}

Deno.serve(handleRequest);
