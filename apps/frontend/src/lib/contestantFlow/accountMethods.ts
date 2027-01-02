import { TooManyRequestsError } from '#lib/api/base/tooManyRequestsError.ts';
import { dataOrThrow } from '#lib/commands/contestant/dataOrThrow.ts';
import type { EntryLinkRefusal } from '#lib/auth/entryFlow/index.ts';
import type { ContestantAccountCommands, EntryRefusal } from '#lib/commands/contestant/account.ts';
import type { CommandResult } from '#lib/commands/index.ts';
import type { ContestantLoginError } from '#lib/contestant/utils/loginError.ts';
import type { ContestantContext } from '#lib/contexts/contestant/index.ts';

/** The methods of the contestant context that act on the user's session and account. */
export type ContestantAccountMethods = Pick<
  ContestantContext,
  | 'signIn'
  | 'signInWithCode'
  | 'checkInvitationCode'
  | 'sendEntryLink'
  | 'resendEntryLink'
  | 'setPassword'
  | 'registerIdentityProviderAccount'
  | 'enrollSecondFactor'
  | 'verifySecondFactor'
  | 'logout'
  | 'deleteAccount'
>;

/**
 * The session and account methods of the contestant context, each of which calls its Command and answers in the form the screens both apps share take.
 * @param commands - The callers of the account Commands.
 */
export function accountMethods(commands: ContestantAccountCommands): ContestantAccountMethods {
  return {
    signIn: async (credentials) => signInAnswer(await commands.signIn(credentials)),
    signInWithCode: async (credentials) => signInAnswer(await commands.signInWithCode(credentials)),
    checkInvitationCode: async (code) => {
      const result = await commands.checkCode(code);
      if (result.type === 'failure' && result.data.type === 'throttled')
        throw new TooManyRequestsError(result.data.retryAfterSeconds);
      return (await dataOrThrow(Promise.resolve(result))).status;
    },
    sendEntryLink: async (request) => linkRefusal(await commands.askForLink(request)),
    resendEntryLink: async () => linkRefusal(await commands.askForLinkAgain({})),
    setPassword: async (options) => {
      const result = await commands.setPassword(options);
      if (result.type !== 'failure') {
        await dataOrThrow(Promise.resolve(result));
        return { type: 'success' };
      }
      const reason = result.data.type;
      return reason === 'current-password-required' || reason === 'current-password-wrong'
        ? { type: 'refused', reason }
        : { type: 'failure' };
    },
    registerIdentityProviderAccount: async (details) => {
      const result = await commands.saveAccountDetails(details);
      return result.type === 'success' ? result.data.outcome : undefined;
    },
    enrollSecondFactor: () => dataOrThrow(commands.setUpSecondFactor({})),
    verifySecondFactor: async (code) => {
      const result = await commands.giveSecondFactor(code);
      if (result.type !== 'failure') {
        await dataOrThrow(Promise.resolve(result));
        return { type: 'success' };
      }
      return { type: 'failure', reason: result.data.type === 'throttled' ? 'throttled' : 'wrong' };
    },
    logout: async (options?: { reason?: ContestantLoginError }) => {
      await dataOrThrow(commands.logOut({ reason: options?.reason }));
    },
    deleteAccount: async () => {
      const result = await commands.deleteAccount({});
      if (result.type === 'failure') return { type: 'failure' };
      await dataOrThrow(Promise.resolve(result));
      return { type: 'success' };
    }
  };
}

/** The status of a refused sign-in, or 500 for one that got no answer. */
function signInAnswer(result: CommandResult<unknown, unknown>): { refused?: number } {
  return result.type === 'success' ? {} : { refused: result.status ?? 500 };
}

function linkRefusal(result: CommandResult<unknown, EntryRefusal>): EntryLinkRefusal | undefined {
  if (result.type !== 'failure') return undefined;
  const { data } = result;
  if (data.type === 'throttled') return { reason: 'throttled', retryAfterSeconds: data.retryAfterSeconds };
  return data.type === 'botCheck' ? { reason: 'botCheck' } : undefined;
}
