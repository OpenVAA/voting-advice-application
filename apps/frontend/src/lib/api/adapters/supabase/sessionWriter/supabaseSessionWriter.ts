import { log } from '@openvaa/app-shared';
import { invokeWithEdgeRuntimeRetry } from '../utils/edgeRuntimeRefusal';
import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import type {
  IdentityAnswer,
  SessionError,
  SessionResult,
  SessionWriter,
  TokenSignInResult,
  VisitorSignIn
} from '../../../base/sessionWriter.type';

/**
 * The Supabase implementation of `SessionWriter`: Supabase Auth, and the Edge Functions `identity-callback`, `password-sign-in` and `voter-session`.
 */
export class SupabaseSessionWriter implements SessionWriter {
  readonly #client: SessionClient;

  /**
   * @param client - The request's own client, or the tab's in a page's load that only calls `isSignedOut`.
   */
  constructor(client: SessionClient) {
    this.#client = client;
  }

  async signInWithPassword(
    ...[credentials]: Parameters<SessionWriter['signInWithPassword']>
  ): ReturnType<SessionWriter['signInWithPassword']> {
    const { visitor, botCheckToken, ...password } = credentials;
    if (visitor) {
      const answer = await this.#signInForVisitor(password, visitor, botCheckToken);
      if (answer !== 'unavailable') return answer;
      log.warn('The password-sign-in function did not answer: the sign-in is counted against this server');
    }
    const { error } = await this.#client.auth.signInWithPassword(
      botCheckToken ? { ...password, options: { captchaToken: botCheckToken } } : password
    );
    if (error?.code === 'captcha_failed') return { error: { ...sessionErrorOf(error), reason: 'botCheckFailed' } };
    return resultOf({ error });
  }

  /**
   * Sign in through the `password-sign-in` function and take the session it answers.
   * @returns `unavailable` when the function gave neither a session nor a refusal of the sign-in.
   */
  async #signInForVisitor(
    password: { email: string; password: string },
    { serverCredential, address }: VisitorSignIn,
    botCheckToken: string | undefined
  ): Promise<SessionResult | 'unavailable'> {
    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      this.#client.functions.invoke('password-sign-in', {
        headers: { [SERVER_CREDENTIAL_HEADER]: serverCredential },
        body: {
          ...password,
          visitor_address: address,
          ...(botCheckToken ? { bot_check_token: botCheckToken } : {})
        },
        timeout: VISITOR_SIGN_IN_TIMEOUT_MS
      })
    ).catch((error: unknown) => ({ data: null, error }));
    if (!error) {
      const { access_token, refresh_token } = (data ?? {}) as { access_token?: unknown; refresh_token?: unknown };
      if (typeof access_token !== 'string' || typeof refresh_token !== 'string') return 'unavailable';
      return resultOf(await this.#client.auth.setSession({ access_token, refresh_token }));
    }
    const { context } = error as { context?: unknown };
    if (!(context instanceof Response)) return 'unavailable';
    const { status } = context;
    const refusal = REFUSALS[status];
    // The edge runtime answers 503 too, for a function that did not run.
    if (!refusal || (status === 503 && !(await isBotCheckUnavailable(context)))) return 'unavailable';
    return { error: { name: 'AuthApiError', ...refusal, status } };
  }

  async signInWithToken(
    ...[{ token, type }]: Parameters<SessionWriter['signInWithToken']>
  ): Promise<TokenSignInResult> {
    const { data, error } = await this.#client.auth.verifyOtp({ token_hash: token, type });
    if (!error) return { signedIn: !!data?.session, error: null };
    const addressTaken =
      type === 'email_change' &&
      error.status === ADDRESS_TAKEN_FAILURE.status &&
      (error.code ?? undefined) === ADDRESS_TAKEN_FAILURE.code;
    return { signedIn: false, error: { ...sessionErrorOf(error), addressTaken } };
  }

  async refreshSession(): Promise<SessionResult> {
    return resultOf(await this.#client.auth.refreshSession());
  }

  async signOut(): Promise<SessionResult> {
    return resultOf(await this.#client.auth.signOut({ scope: 'local' }));
  }

  /**
   * Tell whether the client holds no session, as its `auth.getSession()` answers after a failure.
   *
   * A failed sign-out usually leaves none: when the call to the auth service fails, the auth client removes the session before it answers `{ error }`, and on the server the removal of the cookies is written to the response. An error, a rejection or a session each mean that a session may be left, so they answer `false`: a caller that redirects to the login page on `true` cannot send a live session there, where the gate would send it straight back.
   */
  async isSignedOut(): Promise<boolean> {
    try {
      const { data, error } = await this.#client.auth.getSession();
      return !error && !data.session;
    } catch {
      return false;
    }
  }

  async resolveIdentity(
    ...[{ serverCredential, projectId, idToken, ...asked }]: Parameters<SessionWriter['resolveIdentity']>
  ): Promise<IdentityAnswer> {
    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      this.#client.functions.invoke('identity-callback', {
        headers: { [SERVER_CREDENTIAL_HEADER]: serverCredential },
        body: {
          id_token: idToken,
          project_id: projectId,
          ...(asked.intent === 'sign_in' ? { intent: 'sign_in' } : { entity_type: asked.entityType })
        }
      })
    );
    if (!error) return { result: data?.result, token: data?.token, status: '2xx' };
    // `functions.invoke` keeps the function's response as the error's `context` when the function answered.
    const context: unknown = (error as { context?: unknown }).context;
    if (!(context instanceof Response)) return { status: 'unreachable' };
    const body: unknown = await context.json().catch(() => undefined);
    const result = body && typeof body === 'object' ? (body as { result?: unknown }).result : undefined;
    return { result, status: context.status };
  }

  async countVisit(
    ...[{ serverCredential, projectId, timeoutMs }]: Parameters<SessionWriter['countVisit']>
  ): Promise<boolean> {
    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      this.#client.functions.invoke('voter-session', {
        headers: { [SERVER_CREDENTIAL_HEADER]: serverCredential },
        body: { project_id: projectId },
        timeout: timeoutMs
      })
    );
    if (error) throw error;
    return (data as { admitted?: unknown } | null)?.admitted !== false;
  }
}

/** The part of a Supabase client a session writer uses. */
export type SessionClient = Pick<SupabaseClient, 'auth' | 'functions'>;

/** How long the `password-sign-in` function may take before the sign-in is made directly. Longer than the function's own wait for the bot check's provider, 5 seconds. */
const VISITOR_SIGN_IN_TIMEOUT_MS = 10_000;

/** What the `password-sign-in` function refuses a sign-in for, by status. */
const REFUSALS: Readonly<Record<number, Pick<SessionError, 'message' | 'reason'> | undefined>> = {
  400: { message: 'invalid credentials' },
  422: { message: 'bot check failed', reason: 'botCheckFailed' },
  429: { message: 'rate limited' },
  503: { message: 'bot check unavailable', reason: 'botCheckUnavailable' }
};

/** Whether a 503 is the `password-sign-in` function's own answer that the bot check could not be made. */
async function isBotCheckUnavailable(response: Response): Promise<boolean> {
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => undefined);
  return (body as { status?: unknown } | null | undefined)?.status === 'bot-check-unavailable';
}

function resultOf({ error }: { error: AuthError | null }): SessionResult {
  return { error: error && sessionErrorOf(error) };
}

/**
 * How the auth client reports the verification of an `email_change` link whose new address another account took after the link was mailed: status 500 and no error code, because the change breaks the uniqueness of addresses in the auth service. An expired link, or one a newer link replaced, answers 403 with the code `otp_expired`; a gateway error has another status; an unreachable service has status 0. Any other server failure of the verification with status 500 and no code is read the same way.
 */
const ADDRESS_TAKEN_FAILURE = { status: 500, code: undefined } as const;

function sessionErrorOf({ name, message, status }: AuthError): SessionError {
  return { name, message, status };
}

/** The header the functions that answer this server alone read its secret from: their `SERVER_CREDENTIAL_HEADER`. */
const SERVER_CREDENTIAL_HEADER = 'x-identity-callback-secret';
