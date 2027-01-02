import { z } from 'zod';
import { ContestantSchema, IdSchema } from '../schemas';
import type { Id } from '@openvaa/core';
import type { NominationContest } from '#lib/api/base/dataWriter.type.ts';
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
 * The Commands that move the user in the Contestant App or read what a view offers. They run in the browser, through the app's view controller, and store nothing.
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
  },
  listNominationParents: {
    description:
      'List the parties or alliances a nomination of the candidate or party on the screen can stand under in the given elections and constituencies.',
    payload: z.strictObject({
      contests: z.array(z.strictObject({ electionId: IdSchema, constituencyId: IdSchema })).min(1)
    }),
    effect: 'read'
  }
} as const satisfies CommandRegistry;

/** What a move answers: the view shown, and why it is not the asked one. */
export type MoveReply = { shows: string; unmet?: string; reason?: string };

/** Why a move was not made: the view is in another app, or nothing is left to do. */
export type MoveRefusal = { type: 'leavesApp' | 'noStep' };

/** What a nomination can stand under, and the contests, of those asked about, at which each is nominated itself. */
export type ParentsReply = {
  parents: Array<{ type: string; id: Id; name: string; nominatedIn: ReadonlyArray<NominationContest> }>;
};

/** The move Commands as the contestant context holds them. */
export type ContestantMoveCommands = CommandCallers<
  typeof CONTESTANT_MOVE_COMMANDS,
  Record<'goTo' | 'takeStep', CommandResult<MoveReply, MoveRefusal>> & {
    listNominationParents: CommandResult<ParentsReply, { type: 'refused' }>;
  }
>;
