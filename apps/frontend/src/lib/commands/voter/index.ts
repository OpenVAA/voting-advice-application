import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import type { AppCommands } from '../app';
import type { CommandCallers, CommandRegistry, CommandResult } from '../command.type';

/** The views of the Voter App that can be asked for. */
export const VOTER_VIEWS = [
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
] as const;

/** An id as the Voter App's data carries it. */
const IdSchema = z.string().min(1);

const BookmarkSchema = z.strictObject({
  entityType: z.enum(['alliance', 'candidate', 'organization']),
  entityId: IdSchema,
  electionId: IdSchema,
  constituencyId: IdSchema
});

/** The Commands that move the voter. They store nothing. */
const MOVES = {
  goTo: {
    description:
      'Go to a view of the app. When something the view needs is missing, the view that asks for it is shown instead, and the answer names what is missing.',
    payload: z.strictObject({
      view: z.enum(VOTER_VIEWS),
      questionId: IdSchema.optional().describe('For the view `question`. Left out, it is the first question.'),
      categoryId: IdSchema.optional().describe('For the view `categoryIntro`.'),
      electionId: IdSchema.optional().describe('For the view `results`: the election whose lists to show.'),
      tab: z.enum(ENTITY_TYPE).optional().describe('For the view `results`: the list to show.'),
      entity: z
        .strictObject({ type: z.enum(ENTITY_TYPE), id: IdSchema })
        .optional()
        .describe('For the view `results`: the candidate or party whose details to open.'),
      replace: z
        .boolean()
        .optional()
        .describe("Whether the view takes the place of the present one in the browser's history.")
    }),
    effect: 'read'
  },
  takeStep: {
    description: 'Take a step the view on the screen offers: the next one, the previous one, or past a category.',
    payload: z.strictObject({ step: z.enum(['next', 'previous', 'skip']) }),
    effect: 'read'
  }
} as const satisfies CommandRegistry;

const SELECTION = {
  chooseSelection: {
    description:
      'Choose the elections, the constituencies or both to get advice for. One left out stays as it is, and an empty list forgets the choice.',
    payload: z.strictObject({ electionId: z.array(IdSchema).optional(), constituencyId: z.array(IdSchema).optional() }),
    effect: 'change'
  },
  chooseCategories: {
    description: 'Choose the question categories to answer, where the project lets the voter choose.',
    payload: z.strictObject({ categoryIds: z.array(IdSchema) }),
    effect: 'change'
  },
  startFromQuestion: {
    description:
      'Begin the answering from a question, with every category chosen. The questions before it follow the last one. `null` begins from the first question again and leaves the categories as they are.',
    payload: z.strictObject({ questionId: IdSchema.nullable() }),
    effect: 'change'
  }
} as const satisfies CommandRegistry;

const ANSWERS = {
  answerQuestion: {
    description:
      "Store the voter's answer to a question. The value is a choice's id, a list of choice ids, `true` or `false`, or a number, as the question's type asks.",
    payload: z.strictObject({
      questionId: IdSchema,
      value: z.unknown().refine((value) => value != null, 'A value is needed')
    }),
    effect: 'change'
  },
  deleteAnswer: {
    description: "Remove the voter's answer to a question.",
    payload: z.strictObject({ questionId: IdSchema }),
    effect: 'delete'
  },
  setImportance: {
    description:
      'Set how much a question matters to the voter, as one of the weights the project offers. 1 is the usual.',
    payload: z.strictObject({ questionId: IdSchema, weight: z.number() }),
    effect: 'change'
  },
  pinQuestion: {
    description: 'Pin a question to the top of the opinions, or unpin it.',
    payload: z.strictObject({ questionId: IdSchema, pinned: z.boolean() }),
    effect: 'change'
  },
  chooseAnswerSaving: {
    description:
      "Choose where the voter's answers are kept: on the device, for a later visit, or until the tab is closed.",
    payload: z.strictObject({
      keep: z.enum(['device', 'session']),
      from: z.enum(['beforeQuestions', 'popup', 'menu']).default('menu').describe('Where the voter was asked.')
    }),
    effect: 'change'
  },
  clearAnswers: {
    description:
      'Remove everything the voter has answered. The saved candidates and parties go too, unless they are kept.',
    payload: z.strictObject({ keepBookmarks: z.boolean() }),
    effect: 'delete'
  }
} as const satisfies CommandRegistry;

const SAVED = {
  saveEntity: {
    description:
      "Save a candidate or party, as nominated in one election and constituency, to the voter's list, or take it off the list.",
    payload: BookmarkSchema.extend({ saved: z.boolean() }),
    effect: 'change'
  },
  removeSaved: {
    description: "Take several candidates and parties off the voter's list, or all of them when none is named.",
    payload: z.strictObject({ bookmarks: z.array(BookmarkSchema).optional() }),
    effect: 'delete'
  },
  compareEntity: {
    description: 'While the comparison is on the screen: leave one of the saved out of it, or take it back in.',
    payload: z.strictObject({ nominationId: IdSchema, compared: z.boolean() }),
    effect: 'read'
  }
} as const satisfies CommandRegistry;

const LISTS = {
  orderQuestions: {
    description:
      "Order the questions in the details of a candidate or party, or in the comparison: by category, by how much the candidates differ, by how far the candidate is from the voter, or by the importance the voter gave. An order the voter's answers allow no use of shows as by category.",
    payload: z.strictObject({
      of: z.enum(['details', 'comparison']),
      order: z.enum(['category', 'difference', 'distance', 'weight'])
    }),
    effect: 'read'
  },
  setFilter: {
    description:
      'Set one filter of the list in the results. What is left out does not narrow the list, so the filter alone turns it off.',
    payload: z.strictObject({
      filter: IdSchema.describe('The id of the filter.'),
      values: z
        .array(z.string().nullable())
        .optional()
        .describe('For a filter with options: those let through, with `null` for no answer.'),
      text: z.string().optional().describe('For a filter by text: what the answer must contain.'),
      min: z.number().optional(),
      max: z.number().optional(),
      excludeMissing: z
        .boolean()
        .optional()
        .describe('For a filter by number: whether those without an answer are left out.')
    }),
    effect: 'read'
  },
  resetFilters: {
    description: 'Turn off every filter of the list in the results.',
    payload: z.strictObject({}),
    effect: 'read'
  },
  searchList: {
    description: 'Show only those in the list on the screen whose name contains a text. An empty text shows all.',
    payload: z.strictObject({ text: z.string() }),
    effect: 'read'
  },
  openResultsPreview: {
    description: 'Open or close the preview of the results beside the questions.',
    payload: z.strictObject({ open: z.boolean() }),
    effect: 'read'
  }
} as const satisfies CommandRegistry;

/**
 * Every Command of the Voter App: what a voter can do in it, apart from how it is asked for. They run in the browser, where the voter's data is, and the moves among them go through the app's view controller.
 */
export const VOTER_APP_COMMANDS = { ...MOVES, ...SELECTION, ...ANSWERS, ...SAVED, ...LISTS };

/** What a move answers: the view shown and, when it is not the asked one, the condition that was not met. */
export type VoterMoveReply = { shows: string; unmet?: string; reason?: string };

/**
 * Why a Command was not done:
 * - `noStep`: the view on the screen has no such step, or it is closed until a condition is met, which `unmet` names.
 * - `unknown`: a named election, constituency, category, question, filter, candidate or party is not among those on offer.
 * - `invalidValue`: the question takes no such answer, or the filter no such rule.
 * - `notOffered`: the project does not offer this.
 * - `notShown`: the list or the comparison is not on the screen.
 */
export type VoterRefusal = {
  type: 'noStep' | 'unknown' | 'invalidValue' | 'notOffered' | 'notShown';
  unmet?: string;
};

type VoterCommandResults = {
  [K in keyof typeof VOTER_APP_COMMANDS]: CommandResult<
    K extends keyof typeof MOVES ? VoterMoveReply : Record<string, never>,
    VoterRefusal
  >;
};

/** The Commands as the voter context holds them: the Voter App's own, and those every app has. */
export type VoterAppCommands = CommandCallers<typeof VOTER_APP_COMMANDS, VoterCommandResults> & AppCommands;
