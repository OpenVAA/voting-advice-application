import { z } from 'zod';
import { ContestantSchema, IdSchema } from '../schemas';
import type { CommandCallers, CommandRegistry, CommandResult } from '../command.type';

/** The views of the Contestant App that can be asked for. */
export const CONTESTANT_VIEWS = [
  'login',
  'loginEmail',
  'register',
  'registerCodeEmail',
  'registerCodeSignIn',
  'identityProviderError',
  'emailSent',
  'forgotPassword',
  'help',
  'privacy',
  'home',
  'settings',
  'passwordReset',
  'entityHome',
  'nominations',
  'nominationElections',
  'nominationConstituencies',
  'nominationDetails',
  'profile',
  'questions',
  'question',
  'preview'
] as const;

/**
 * The Commands that move the user in the Contestant App. They run in the browser, through the app's view controller, and store nothing.
 */
export const CONTESTANT_MOVE_COMMANDS = {
  goTo: {
    description:
      'Go to a view of the Contestant App. The answer says which view is shown for it and, when that is another one, the condition that was not met.',
    payload: z.strictObject({
      view: z.enum(CONTESTANT_VIEWS),
      /** The candidate or party the view is about. Left out, it is the one on the screen. */
      entity: ContestantSchema.optional(),
      questionId: IdSchema.optional(),
      /** What the view's address carries beside its entity and question, such as the elections a step of the nomination editor was reached with. */
      params: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional(),
      /** Whether the view takes the place of the present one in the browser's history. */
      replace: z.boolean().optional()
    }),
    effect: 'read'
  },
  takeStep: {
    description: 'Go to the next thing the candidate or party on the screen has left to do, or to its preview.',
    payload: z.strictObject({}),
    effect: 'read'
  }
} as const satisfies CommandRegistry;

/** What a move answers: the view shown, and why it is not the asked one. */
export type MoveReply = { shows: string; unmet?: string; reason?: string };

/** Why a move was not made: the view is in another app, or nothing is left to do. */
export type MoveRefusal = { type: 'leavesApp' | 'noStep' };

/** The move Commands as the contestant context holds them. */
export type ContestantMoveCommands = CommandCallers<
  typeof CONTESTANT_MOVE_COMMANDS,
  Record<keyof typeof CONTESTANT_MOVE_COMMANDS, CommandResult<MoveReply, MoveRefusal>>
>;
