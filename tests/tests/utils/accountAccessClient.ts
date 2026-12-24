/**
 * The `account-access` Edge Function, called as an anonymous visitor calls it: the publishable key and nothing else. A link request that names a completion witness is the one exception: it carries the secret key as its bearer, because the function keeps a witness only on such a request.
 *
 * One function per operation. Each returns the status and the parsed JSON body with no interpretation, so a test can compare two answers whole.
 *
 * Nothing here logs or throws a code, a password, a token or a key. An error names the operation and the status.
 */

import { supabasePublishableKey } from './supabasePublishableKey';
import { supabaseSecretKey } from './supabaseSecretKey';
import { supabaseUrl } from './supabaseUrl';
import {
  EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS,
  isEdgeRuntimeRefusal
} from '../../../apps/frontend/src/lib/api/adapters/supabase/utils/edgeRuntimeRefusal';

/** The endpoint of the function. */
function accountAccessUrl(): string {
  return `${supabaseUrl()}/functions/v1/account-access`;
}

/** What the function answered: its status and its JSON body, as received. */
export interface AccountAccessAnswer {
  status: number;
  body: unknown;
}

/**
 * One `POST` to the function with the publishable key as `apikey`, and as bearer unless `bearer` names another key.
 *
 * A request the edge runtime refused before any worker ran it is sent once more after a short wait, as the application's own client does, and the answer is the second request's: the function did no work for the first.
 *
 * @param operation - The operation named in the body, and in an error.
 * @param fields - The body's other fields. A field whose value is `undefined` is not sent.
 * @param headers - Extra request headers. They cannot replace the key headers.
 * @param bearer - The key sent as bearer in place of the publishable key.
 * @throws Error naming the operation and the status when the body is not JSON.
 */
async function post(
  operation: string,
  fields: Record<string, unknown>,
  headers: Record<string, string> = {},
  bearer?: string
): Promise<AccountAccessAnswer> {
  const answer = await postOnce(operation, fields, headers, bearer);
  if (!isEdgeRuntimeRefusal(answer.status, answer.body)) return answer;
  await new Promise((resolve) => setTimeout(resolve, EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS));
  return postOnce(operation, fields, headers, bearer);
}

/** One `POST` to the function, as {@link post} describes, with no second request. */
async function postOnce(
  operation: string,
  fields: Record<string, unknown>,
  headers: Record<string, string>,
  bearer: string | undefined
): Promise<AccountAccessAnswer> {
  const key = supabasePublishableKey();
  const response = await fetch(accountAccessUrl(), {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${bearer ?? key}`
    },
    body: JSON.stringify({ operation, ...fields })
  });
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`account-access ${operation}: status ${response.status} with a body that is not JSON`);
  }
  return { status: response.status, body };
}

/**
 * Ask whether a code is valid, used or unknown.
 *
 * @param params.projectId - The project the code belongs to.
 * @param params.code - The code as typed.
 */
export function checkCode({ projectId, code }: { projectId: string; code: string }): Promise<AccountAccessAnswer> {
  return post('check-code', { project_id: projectId, code });
}

/**
 * Ask for a sign-in link: by address, by code and address, or by code alone.
 *
 * The answer says nothing about whether a mail is sent. A test that asserts on the mail, or on its absence, passes a `witness` it opened with the service role and waits for that witness to finish; such a request is sent with the secret key as its bearer, without which the function ignores the witness.
 *
 * @param params.projectId - The project the request is made in. Absent, the request names no project.
 * @param params.email - The address typed.
 * @param params.code - The code typed.
 * @param params.locale - The locale of the mail and of the link's path.
 * @param params.witness - The id of a completion witness the service role opened.
 * @param params.headers - Extra request headers.
 */
export function requestLink({
  projectId,
  email,
  code,
  locale,
  witness,
  headers
}: {
  projectId?: string;
  email?: string;
  code?: string;
  locale?: string;
  witness?: string;
  headers?: Record<string, string>;
}): Promise<AccountAccessAnswer> {
  return post(
    'request-link',
    { project_id: projectId, email, code, locale, witness },
    headers,
    witness === undefined ? undefined : supabaseSecretKey()
  );
}

/**
 * Ask for a password-recovery mail for an address, as a login page's "Forgot Password?" asks for it.
 *
 * The answer says nothing about whether a mail is sent, as for {@link requestLink}; a `witness` is passed and sent the same way.
 *
 * @param params.projectId - The project the request is made in. Absent, the request names no project.
 * @param params.email - The address typed.
 * @param params.locale - The locale of the mail and of the link's path.
 * @param params.app - The app the request is made in, when it is not the Contestant App.
 * @param params.witness - The id of a completion witness the service role opened.
 * @param params.headers - Extra request headers.
 */
export function requestRecovery({
  projectId,
  email,
  locale,
  app,
  witness,
  headers
}: {
  projectId?: string;
  email: string;
  locale?: string;
  app?: 'admin';
  witness?: string;
  headers?: Record<string, string>;
}): Promise<AccountAccessAnswer> {
  return post(
    'request-recovery',
    { project_id: projectId, email, locale, app, witness },
    headers,
    witness === undefined ? undefined : supabaseSecretKey()
  );
}

/**
 * Sign in with a used code and its claimant's password.
 *
 * @param params.projectId - The project the code belongs to.
 * @param params.code - The code as typed.
 * @param params.password - The password as typed.
 */
export function codeSignIn({
  projectId,
  code,
  password
}: {
  projectId: string;
  code: string;
  password: string;
}): Promise<AccountAccessAnswer> {
  return post('code-sign-in', { project_id: projectId, code, password });
}
