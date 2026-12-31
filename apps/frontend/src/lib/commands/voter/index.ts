import { z } from 'zod';
import type { CommandCallers, CommandRegistry, CommandResult } from '../command.type';

/** An id as the Voter App's data carries it. */
const IdSchema = z.string().min(1);

const IntentSchema = z.strictObject({
  view: z.enum([
    'home',
    'intro',
    'info',
    'about',
    'privacy',
    'nominations',
    'elections',
    'constituencies',
    'questionsIntro',
    'categoryIntro',
    'question',
    'results',
    'bookmarks',
    'comparison'
  ]),
  questionId: IdSchema.optional(),
  categoryId: IdSchema.optional(),
  electionId: z.string().optional().describe('In the results: the election whose list to show.'),
  tab: z.enum(['candidate', 'organization', 'alliance']).optional().describe('In the results: the list to show.'),
  entity: z
    .strictObject({
      type: z.enum(['candidate', 'organization', 'alliance', 'faction']),
      id: IdSchema,
      nominationId: IdSchema.optional()
    })
    .optional()
});

/**
 * Every Command of the Voter App: what a voter can do in it, apart from how it is asked for. A button, a chat assistant and a test all call these.
 *
 * They run in the browser, where the voter's answers and choices are kept, and each goes through the view controller.
 */
export const VOTER_APP_COMMANDS = {
  goTo: {
    description:
      'Ask for a view. When a condition of the view is unmet, the view that resolves it is shown in its place, and the wanted view follows by itself once it is met.',
    payload: z.strictObject({
      to: IntentSchema,
      keepScroll: z.boolean().optional().describe('Keep the place on the page, for a change within one view.')
    }),
    effect: 'read'
  },
  takeStep: {
    description: 'Take a step the shown view offers: the next one, the previous one, or a way to skip.',
    payload: z.strictObject({ step: z.enum(['next', 'previous', 'skip']) }),
    effect: 'read'
  },
  chooseSelection: {
    description:
      'Choose the elections, the constituencies or both to get advice for. A member left out keeps its value, and null clears it.',
    payload: z.strictObject({
      electionId: z.array(IdSchema).min(1).nullable().optional(),
      constituencyId: z.array(IdSchema).min(1).nullable().optional()
    }),
    effect: 'change'
  },
  startFromQuestion: {
    description:
      'Start the answering from the shown question, or the one named, with every category chosen. The questions before it follow the last one.',
    payload: z.strictObject({ questionId: IdSchema.optional() }),
    effect: 'change'
  },
  chooseAnswerSaving: {
    description:
      'Choose where the voter’s answers are kept: on the device, to continue later, or in this tab only. Only while the app asks.',
    payload: z.strictObject({ keep: z.enum(['device', 'session']) }),
    effect: 'change'
  },
  answerQuestion: {
    description: 'Answer the shown question, or the one named. The value has the form of the question’s type.',
    payload: z.strictObject({ questionId: IdSchema.optional(), value: z.unknown() }),
    effect: 'change'
  },
  deleteAnswer: {
    description: 'Remove the answer to the shown question, or to the one named.',
    payload: z.strictObject({ questionId: IdSchema.optional() }),
    effect: 'delete'
  }
} as const satisfies CommandRegistry;

/** What a Voter App Command answers when it is done: for a move, the view it leads to and the condition in the way. */
export type VoterCommandSuccess = { shows?: string; blockedBy?: string };

/** Why a Voter App Command was not done. */
export type VoterCommandFailure = { type: 'noSuchStep' | 'noQuestion' | 'notAsked' | 'error'; error?: string };

/** The Voter App's Commands as its view controller holds them. */
export type VoterAppCommands = CommandCallers<
  typeof VOTER_APP_COMMANDS,
  { [K in keyof typeof VOTER_APP_COMMANDS]: CommandResult<VoterCommandSuccess, VoterCommandFailure> }
>;
