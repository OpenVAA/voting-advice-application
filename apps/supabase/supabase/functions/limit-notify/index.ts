/**
 * Limit-notify Edge Function: mails the admins of a project and of its account before one of the project's limits is used up.
 *
 * POST /functions/v1/limit-notify with the body `{ "project_id": <uuid> }`, called only by the database: the daily job `openvaa-ask-for-limit-notices` queues one request for each project with something to say, with the service-role key the database keeps in `storage_config`. A request that presents no service-role key is answered 401 before its body is read. The recipients and what is due come from `public.limit_notice_claim`, which the service role alone may call, so no address enters or leaves through the request.
 *
 * The flow and the answers are those of `_shared/claimedNotice.ts`: one mail for each recipient, which names every limit that is due at once, in the project's default locale. When no mail was accepted the claim is released and the next day's job asks again.
 *
 * Every line the function writes is one JSON object, but for the `[api-keys]` line of `_shared/apiKeys.ts`, and no line carries an address.
 *
 * Environment variables: those of `support-notify`, read by the same shared modules; `MAIL_REPLY_TO`, when set, is the mail's Reply-To.
 */

import { LIMIT_NOTICE } from './limitNotice.ts';
import { handleNotice } from '../_shared/claimedNotice.ts';
import { jsonAnswer } from '../_shared/cors.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { noticeDepsOf } from '../_shared/noticeDeps.ts';

const log = makeLog('limit-notify');

Deno.serve(async (req: Request): Promise<Response> => {
  const { readBody, deps } = noticeDepsOf(req, {
    log,
    parameter: 'p_project_id',
    claim: 'limit_notice_claim',
    failed: 'limit_notice_failed',
    sent: 'limit_notice_sent'
  });
  const answer = await handleNotice(readBody, deps, LIMIT_NOTICE);
  return jsonAnswer(answer.body, answer.status);
});
