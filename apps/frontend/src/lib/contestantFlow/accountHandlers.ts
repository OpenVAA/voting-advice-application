import { TooManyRequestsError } from '#lib/api/base/tooManyRequestsError.ts';
import { BOT_CHECK_FIELD, takeBotCheckToken } from '#lib/botCheck/index.ts';
import { CONTESTANT_ACCOUNT_COMMANDS } from '#lib/commands/contestant/account.ts';
import { localTransport, refuse } from '#lib/flow/index.ts';
import { applyAction, deserialize } from '$app/forms';
import type { DataWriter } from '#lib/api/base/dataWriter.type.ts';
import type { EntryFlowHolder, EntryLinkRefusal } from '#lib/auth/entryFlow/index.ts';
import type { EntryRefusal } from '#lib/commands/contestant/account.ts';
import type { CommandTransport } from '#lib/commands/index.ts';
import type { ContestantLoginError } from '#lib/contestant/utils/loginError.ts';
import type { AuthContext } from '#lib/contexts/auth/index.ts';
import type { LocalCommandHandlers, LocalRefusal } from '#lib/flow/index.ts';

/** What the account Commands work with. */
export type ContestantSession = {
  auth: Pick<AuthContext, 'setPassword' | 'deleteAccount' | 'enrollSecondFactor' | 'verifySecondFactor'>;
  entryFlow: Pick<EntryFlowHolder, 'holdCode' | 'send' | 'resend' | 'clear'>;
  writer: () => Pick<DataWriter, 'checkInvitationCode' | 'registerIdentityProviderAccount'>;
  /** The address of a page whose form action signs the user in. */
  addressOf: (route: 'ContestantAppLoginEmail' | 'ContestantAppRegisterCodeSignIn') => string;
  /** Ends the session and goes to the login page. */
  logout: (reason?: ContestantLoginError) => Promise<void>;
};

const HANDLERS: LocalCommandHandlers<typeof CONTESTANT_ACCOUNT_COMMANDS, ContestantSession> = {
  signIn: async (session, { email, password, redirectTo }) => {
    const token = await takeBotCheckToken();
    return signInThrough(session, 'ContestantAppLoginEmail', {
      email,
      password,
      ...(redirectTo && { redirectTo }),
      ...(token && { [BOT_CHECK_FIELD]: token })
    });
  },
  signInWithCode: (session, credentials) => signInThrough(session, 'ContestantAppRegisterCodeSignIn', credentials),
  checkCode: async ({ entryFlow, writer }, { code }) => {
    try {
      const status = await writer().checkInvitationCode({ code });
      if (status === 'valid' || status === 'used') entryFlow.holdCode({ code, status });
      return { status };
    } catch (err) {
      if (!(err instanceof TooManyRequestsError)) throw err;
      return refuse({ type: 'throttled', retryAfterSeconds: err.retryAfterSeconds }, 429);
    }
  },
  askForLink: async ({ entryFlow }, request) => linkAnswer(await entryFlow.send(request)),
  askForLinkAgain: async ({ entryFlow }) => linkAnswer(await entryFlow.resend()),
  setPassword: async ({ auth }, options) => {
    const result = await auth.setPassword(options);
    if (result.type === 'success') return {};
    return refuse({ type: result.type === 'refused' ? result.reason : 'notSaved' });
  },
  saveAccountDetails: async ({ writer }, details) => {
    const outcome = await writer().registerIdentityProviderAccount(details);
    return outcome ? { outcome } : refuse({ type: 'notSaved' });
  },
  setUpSecondFactor: ({ auth }) => auth.enrollSecondFactor(),
  giveSecondFactor: async ({ auth }, code) => {
    const result = await auth.verifySecondFactor(code);
    return result.type === 'success' ? {} : refuse({ type: result.reason });
  },
  logOut: ({ logout }, { reason }) => logout(reason),
  deleteAccount: async ({ auth }) => {
    const { type } = await auth.deleteAccount();
    return type === 'success' ? {} : refuse({ type: 'refused' });
  }
};

/** The transport of the account Commands, which runs them in the browser over its session. */
export function accountTransport(session: () => ContestantSession): CommandTransport {
  return localTransport(CONTESTANT_ACCOUNT_COMMANDS, HANDLERS, session);
}

/**
 * Posts a sign-in to the form action of its page, which sets the session's cookies, and follows the action's redirect.
 *
 * What the entry flow holds goes only after the navigation: the page that signs in with a held code leaves as soon as the code does.
 */
async function signInThrough(
  { addressOf, entryFlow }: ContestantSession,
  route: Parameters<ContestantSession['addressOf']>[0],
  fields: Record<string, string>
): Promise<LocalRefusal | void> {
  const response = await fetch(addressOf(route), {
    method: 'POST',
    headers: { accept: 'application/json', 'x-sveltekit-action': 'true' },
    cache: 'no-store',
    body: new URLSearchParams(fields)
  });
  const result = deserialize(await response.text());
  if (result.type === 'failure') return refuse({ type: 'refused' }, result.status);
  if (result.type !== 'redirect') throw new Error(`The sign-in was answered with no redirect: ${response.status}`);
  await applyAction(result);
  entryFlow.clear();
}

function linkAnswer(refusal: EntryLinkRefusal | undefined): Record<never, never> | LocalRefusal<EntryRefusal> {
  if (!refusal) return {};
  return refusal.reason === 'throttled'
    ? refuse({ type: 'throttled', retryAfterSeconds: refusal.retryAfterSeconds }, 429)
    : refuse({ type: 'botCheck' }, 422);
}
