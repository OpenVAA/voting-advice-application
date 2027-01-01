import { AI_WRITTEN_LISTS } from '@openvaa/app-shared';
import { QUESTION_INFO_OPERATION } from '@openvaa/question-info';
import { z } from 'zod';
import { NOT_PREVIEWED } from './notPreviewed';
import { IdSchema, VersionSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

const programUse = { tool: false, reason: 'The request stays open for the minutes the job takes.' } as const;

const JobSchema = z.strictObject({
  electionId: IdSchema,
  /** The questions; none for every opinion question of the election. */
  questionIds: z.array(IdSchema),
  /** The language the texts are written in. */
  language: z.string().min(1)
});

/** The Commands on the jobs a language model does and on the drafts they write. */
export const JOB_COMMANDS = {
  condenseArguments: {
    description: 'Have the arguments of the candidates on an election’s questions condensed by a language model.',
    payload: JobSchema,
    effect: 'change',
    programUse
  },
  generateQuestionInfo: {
    description: 'Have background information on an election’s questions written by a language model.',
    payload: JobSchema.extend({
      operations: z.array(z.enum(QUESTION_INFO_OPERATION)).min(1),
      sectionTopics: z.array(z.string().trim().min(1)),
      customInstructions: z.string().trim(),
      questionContext: z.string().trim()
    }),
    effect: 'change',
    programUse
  },
  stopJobs: {
    description: 'Ask a running job, or every running job when none is named, to stop.',
    payload: z.strictObject({ id: z.string().min(1).optional() }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  reviewAiDrafts: {
    description:
      'Approve or discard the unapproved texts of one kind that a language model wrote for a question in one language.',
    payload: z.strictObject({
      questionId: IdSchema,
      /** The language the texts are in. */
      language: z.string().min(1),
      kind: z.enum(AI_WRITTEN_LISTS),
      /** The version of the question's drafts the texts were read at. */
      expectedVersion: VersionSchema,
      decision: z.enum(['approve', 'discard'])
    }),
    effect: 'change',
    programUse: { tool: false, reason: 'Only a person approves a text a language model wrote.' }
  }
} as const satisfies CommandRegistry;
