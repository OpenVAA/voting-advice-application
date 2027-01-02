import { z } from 'zod';
import type { InvitationCodeStatus, SecondFactorEnrollment } from '#lib/api/base/dataWriter.type.ts';
import type { IdentityProviderRegistrationResult } from '#lib/server/contestant/identityProviderRegistration.ts';
import type { CommandCallers, CommandRegistry, CommandResult } from '../command.type';

/** An address as typed: the server judges it. */
const TypedEmailSchema = z.string().trim().min(1);
const CodeSchema = z.string().trim().min(1);
const PasswordSchema = z.string().min(1);
const TextsSchema = z.record(z.string(), z.string());

/**
 * The Commands on the user's session and account: arriving, leaving and what the account is held by. They run in the browser, over the session the browser holds, and each request they make is judged by the server as the page's own would be.
 */
export const CONTESTANT_ACCOUNT_COMMANDS = {
  signIn: {
    description: 'Sign in with an email address and a password, and go to the home of the app.',
    payload: z.strictObject({
      email: TypedEmailSchema,
      password: PasswordSchema,
      /** The path of this app to go to instead of its home. */
      redirectTo: z.string().optional()
    }),
    effect: 'change'
  },
  signInWithCode: {
    description: 'Sign in with a registration code that was used before and the password of the account that used it.',
    payload: z.strictObject({ code: CodeSchema, password: PasswordSchema }),
    effect: 'change'
  },
  checkCode: {
    description:
      'Ask what a registration code is good for, and keep a good one for the next screen. A valid code is registered with an email address, and a used one signs in with a password.',
    payload: z.strictObject({ code: CodeSchema }),
    effect: 'read'
  },
  askForLink: {
    description:
      'Ask for an email with a link that signs in or sets a new password. The answer is the same whether or not the address has an account.',
    payload: z.strictObject({
      /** The screen asked from, which decides the kind of link. */
      origin: z.enum(['signIn', 'register', 'registerEmail', 'registerSignIn', 'forgotPassword']),
      email: TypedEmailSchema.optional(),
      code: CodeSchema.optional()
    }),
    effect: 'send'
  },
  askForLinkAgain: {
    description: 'Ask again for the email asked for last.',
    payload: z.strictObject({}),
    effect: 'send'
  },
  setPassword: {
    description: 'Set the password of the signed-in account. An account that signed in with one gives that too.',
    payload: z.strictObject({ password: PasswordSchema, currentPassword: PasswordSchema.optional() }),
    effect: 'change'
  },
  saveAccountDetails: {
    description:
      'Complete the account an identity provider made: save its email address and the names of its organization, send the confirmation of the address again, or acknowledge that the account was found.',
    payload: z.discriminatedUnion('intent', [
      z.strictObject({
        intent: z.literal('save'),
        name: TextsSchema.optional(),
        shortName: TextsSchema.optional(),
        email: z.string().optional()
      }),
      z.strictObject({ intent: z.literal('resend') }),
      z.strictObject({ intent: z.literal('acknowledge') })
    ]),
    effect: 'change'
  },
  setUpSecondFactor: {
    description: "Start to set up an authenticator app as the account's second factor.",
    payload: z.strictObject({}),
    effect: 'change',
    programUse: { tool: false, reason: 'The answer holds the secret of the second factor, which only its owner sees.' }
  },
  giveSecondFactor: {
    description: "Give a code of the account's authenticator app.",
    payload: z.strictObject({
      code: z.string().regex(/^\d{6}$/),
      /** The set-up the code completes. */
      factorId: z.string().optional()
    }),
    effect: 'change'
  },
  logOut: {
    description: 'Log out and go to the login page. Edits that are not saved are discarded.',
    payload: z.strictObject({
      /** Why the session ends, when the user did not ask for it. The login page says so. */
      reason: z
        .enum(['loginFailed', 'authError', 'emailTaken', 'loggedOutAutomatically', 'loggedOutElsewhere'])
        .optional()
    }),
    effect: 'change'
  },
  deleteAccount: {
    description: "Delete the signed-in user's account with what is stored with it.",
    payload: z.strictObject({}),
    effect: 'delete',
    programUse: { tool: false, reason: 'It cannot be undone, so the user does it on the settings page.' }
  }
} as const satisfies CommandRegistry;

type AccountCommand = keyof typeof CONTESTANT_ACCOUNT_COMMANDS;

/** Nothing but that it was done. */
type Done = Record<never, never>;

/** A request refused before anything in it was read: too many of them from one caller, or a bot check that did not pass. */
export type EntryRefusal = { type: 'throttled'; retryAfterSeconds: number } | { type: 'botCheck' };

/** What each account Command answers. A refused sign-in is told apart by its status alone. */
export type ContestantAccountResults = {
  signIn: CommandResult<Done, { type: 'refused' }>;
  signInWithCode: CommandResult<Done, { type: 'refused' }>;
  checkCode: CommandResult<{ status: InvitationCodeStatus }, Extract<EntryRefusal, { type: 'throttled' }>>;
  askForLink: CommandResult<Done, EntryRefusal>;
  askForLinkAgain: CommandResult<Done, EntryRefusal>;
  setPassword: CommandResult<
    Done,
    { type: 'current-password-required' | 'current-password-wrong' | 'notSaved' | 'error' }
  >;
  saveAccountDetails: CommandResult<{ outcome: IdentityProviderRegistrationResult }, { type: 'notSaved' }>;
  setUpSecondFactor: CommandResult<SecondFactorEnrollment>;
  giveSecondFactor: CommandResult<Done, { type: 'wrong' | 'throttled' | 'error' }>;
  logOut: CommandResult<Done>;
  deleteAccount: CommandResult<Done, { type: 'refused' }>;
};

/** The account Commands as the contestant context holds them. */
export type ContestantAccountCommands = CommandCallers<
  typeof CONTESTANT_ACCOUNT_COMMANDS,
  Record<AccountCommand, unknown> & ContestantAccountResults
>;
