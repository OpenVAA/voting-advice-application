/**
 * Voter-session Edge Function: counts one visit to a project's questions and results against its plan, and says whether the visit may go on.
 *
 * POST /functions/v1/voter-session with the body `{ "project_id": <uuid> }`, called only by the frontend server, which decides what one visit is and presents a credential derived from its secret (`credential.ts`) in `x-identity-callback-secret`; every other caller is answered 401. The answer is `{ admitted }`. Nothing about the visitor is sent to the function, and it writes a log line only when it fails, so no line is written for each visit.
 *
 * Environment variables:
 * - IDENTITY_CALLBACK_SERVER_SECRET: the frontend server's secret, the same value as in the frontend server's environment (required; while it is unset nothing is counted)
 * - SUPABASE_URL: set by the platform
 * - SUPABASE_SECRET_KEYS, the legacy SUPABASE_SERVICE_ROLE_KEY and FUNCTIONS_SECRET_KEY_NAME: the function's key, read through `_shared/apiKeys.ts`
 */

import { countVisit } from './count.ts';
import { secretClient } from '../_shared/clients.ts';
import { jsonAnswer } from '../_shared/cors.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { SERVER_CREDENTIAL_HEADER } from '../_shared/serverCredential.ts';

const log = makeLog('voter-session');

Deno.serve(async (req: Request): Promise<Response> => {
  const { status, body } = await countVisit({
    presented: req.headers.get(SERVER_CREDENTIAL_HEADER),
    secret: Deno.env.get('IDENTITY_CALLBACK_SERVER_SECRET'),
    readBody: async () => await req.json(),
    count: async (projectId) => {
      const { data, error } = await secretClient().rpc('start_voter_session', { p_project_id: projectId });
      if (error) throw error;
      return data;
    },
    log
  });
  return jsonAnswer(body, status);
});
