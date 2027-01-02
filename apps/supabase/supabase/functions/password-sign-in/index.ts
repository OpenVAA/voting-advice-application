/**
 * Password-sign-in Edge Function: signs a visitor in with an address and a password, so that the auth service counts the attempt against the visitor's network address and not against the frontend server's.
 *
 * POST /functions/v1/password-sign-in with the body `{ "email", "password", "visitor_address", "captcha_token" }`, called only by the frontend server, which presents a credential derived from its secret in `x-identity-callback-secret` and names the address the request came from. The function asks the auth service with the project's secret key and the address in `Sb-Forwarded-For`, which the auth service honours when `security_sb_forwarded_for_enabled` is on, and answers the session's tokens.
 *
 * Environment variables:
 * - IDENTITY_CALLBACK_SERVER_SECRET: the frontend server's secret, the same value as in the frontend server's environment (required; while it is unset nobody is signed in here)
 * - CAPTCHA_SECRET: the bot check's secret, read through `_shared/botCheckEnv.ts` (optional; while it is set, a sign-in needs a `captcha_token` the provider accepts)
 * - SUPABASE_URL: set by the platform
 * - SUPABASE_SECRET_KEYS, the legacy SUPABASE_SERVICE_ROLE_KEY and FUNCTIONS_SECRET_KEY_NAME: the function's key, read through `_shared/apiKeys.ts`
 */

import { signInForVisitor } from './signIn.ts';
import { botCheck } from '../_shared/botCheckEnv.ts';
import { secretClient } from '../_shared/clients.ts';
import { jsonAnswer } from '../_shared/cors.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { SERVER_CREDENTIAL_HEADER } from '../_shared/serverCredential.ts';

const log = makeLog('password-sign-in');

Deno.serve(async (req: Request): Promise<Response> => {
  const { status, body } = await signInForVisitor({
    presented: req.headers.get(SERVER_CREDENTIAL_HEADER),
    secret: Deno.env.get('IDENTITY_CALLBACK_SERVER_SECRET'),
    readBody: async () => await req.json(),
    botCheck: botCheck(),
    signIn: async (credentials, visitorAddress) => {
      const client = secretClient(
        visitorAddress ? { global: { headers: { 'Sb-Forwarded-For': visitorAddress } } } : {}
      );
      const { data, error } = await client.auth.signInWithPassword(credentials);
      if (error || !data.session) return { ok: false, status: error?.status };
      return { ok: true, accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
    },
    log
  });
  return jsonAnswer(body, status);
});
