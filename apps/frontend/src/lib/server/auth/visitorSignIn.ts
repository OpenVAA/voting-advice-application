import { createHmac } from 'node:crypto';
import { constants } from '#lib/server/constants.ts';
import type { RequestEvent } from '@sveltejs/kit';
import type { VisitorSignIn } from '#lib/api/base/sessionWriter.type.ts';

/** The HMAC message the credential is derived with. The `password-sign-in` Edge Function derives the same value from the same text (`CREDENTIAL_PURPOSE` in `apps/supabase/supabase/functions/password-sign-in/signIn.ts`); the two must be identical. */
const PASSWORD_SIGN_IN_PURPOSE = 'openvaa/password-sign-in/credential/v1';

/**
 * What lets a password sign-in be counted against the visitor's network address: this server's credential for the `password-sign-in` function, and the address the request came from.
 * @param event - The request.
 * @returns `undefined` while `IDENTITY_CALLBACK_SERVER_SECRET` is unset; the sign-in is then counted against this server's address.
 */
export function visitorSignInOf(event: Pick<RequestEvent, 'getClientAddress'>): VisitorSignIn | undefined {
  const secret = constants.IDENTITY_CALLBACK_SERVER_SECRET;
  if (!secret) return undefined;
  return {
    serverSecret: createHmac('sha256', secret).update(PASSWORD_SIGN_IN_PURPOSE).digest('base64url'),
    address: addressOf(event)
  };
}

function addressOf(event: Pick<RequestEvent, 'getClientAddress'>): string | undefined {
  try {
    return event.getClientAddress();
  } catch {
    return undefined;
  }
}
