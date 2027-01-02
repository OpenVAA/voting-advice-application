import { QuestionReorderPayloadSchema } from '@openvaa/app-shared';
import { QUESTION_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { CHOICE_KEY_PATTERN } from '#lib/admin/questions/questionForm.ts';
import { NOT_PREVIEWED } from './notPreviewed';
import { IdSchema, LocalizedTextsSchema, RowSchema, VersionSchema } from '../schemas';
import type { CategoryFormValues } from '#lib/admin/questions/categoryForm.ts';
import type { SharedQuestion } from '#lib/admin/questions/choiceScale.ts';
import type { FormChoice, QuestionFormModel } from '#lib/admin/questions/questionForm.ts';
import type { CommandRegistry } from '../command.type';

/** Whether a write that changes what stored answers mean or rewords an answered question has been agreed to by a person. */
const ConfirmedSchema = z.boolean().default(false);

const ChoicesSchema: z.ZodType<Array<FormChoice>> = z
  .array(
    z.strictObject({
      key: z.string().regex(CHOICE_KEY_PATTERN),
      id: z.string().refine((id) => id.trim() !== '', 'Empty'),
      label: LocalizedTextsSchema,
      value: z.string().trim()
    })
  )
  .refine((choices) => new Set(choices.map(({ key }) => key)).size === choices.length, 'Two choices have the same key')
  .refine((choices) => new Set(choices.map(({ id }) => id)).size === choices.length, 'Two choices have the same id');

/** The ids of a scope, each once; none means every one. */
const ScopeIdsSchema = z
  .array(z.string())
  .nullable()
  .transform((ids) => (ids?.length ? [...new Set(ids)] : null));

/** A question's editable contents. */
export const QuestionSchema = z.strictObject({
  name: LocalizedTextsSchema,
  short_name: LocalizedTextsSchema,
  info: LocalizedTextsSchema,
  type: z.enum(['', ...Object.values(QUESTION_TYPE)]),
  category_id: z.string().trim(),
  choices: ChoicesSchema,
  settings: z.record(z.string(), z.union([z.string().trim(), z.boolean()])),
  allowOpen: z.boolean(),
  required: z.boolean(),
  election_ids: ScopeIdsSchema,
  constituency_ids: ScopeIdsSchema,
  entity_type: ScopeIdsSchema
}) satisfies z.ZodType<QuestionFormModel>;

/** A question category's editable contents. */
export const QuestionCategorySchema = z.strictObject({
  name: LocalizedTextsSchema,
  short_name: LocalizedTextsSchema,
  info: LocalizedTextsSchema,
  category_type: z.string().nullable(),
  election_ids: z.array(z.string()),
  constituency_ids: z.array(z.string()),
  entity_type: z.array(z.string())
}) satisfies z.ZodType<CategoryFormValues>;

const DraftSchema = z.strictObject({ id: IdSchema, draft: z.boolean() });

/** The Commands that change the project's questions and their categories. */
export const QUESTION_COMMANDS = {
  createQuestion: {
    description: 'Add a question to a category as a draft.',
    payload: z.strictObject({ question: QuestionSchema }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveQuestion: {
    description: 'Edit a question.',
    payload: z.strictObject({
      id: IdSchema,
      expectedVersion: VersionSchema,
      confirmed: ConfirmedSchema,
      question: QuestionSchema,
      /** The other questions with the same choices that get the edited ones too, all or none of them. */
      shareChoicesWith: z
        .array(z.strictObject({ id: IdSchema, expectedVersion: VersionSchema }) satisfies z.ZodType<SharedQuestion>)
        .default([])
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  setQuestionDraft: {
    description: 'Publish a question, or make it a draft again.',
    payload: DraftSchema,
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  deleteQuestion: {
    description: 'Delete a question and every answer to it.',
    payload: RowSchema,
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  deleteQuestions: {
    description: 'Delete several questions and every answer to them, all at once.',
    payload: z.strictObject({ ids: z.array(IdSchema).min(1) }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  createQuestionCategory: {
    description: 'Add a question category as a draft.',
    payload: z.strictObject({ category: QuestionCategorySchema }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveQuestionCategory: {
    description: 'Edit a question category.',
    payload: z.strictObject({
      id: IdSchema,
      expectedVersion: VersionSchema,
      confirmed: ConfirmedSchema,
      category: QuestionCategorySchema
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  setQuestionCategoryDraft: {
    description: 'Publish a question category, or make it a draft again.',
    payload: DraftSchema,
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  deleteQuestionCategory: {
    description: 'Delete a question category that holds no questions.',
    payload: RowSchema,
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  reorderQuestions: {
    description:
      'Set the order of every question category and of the questions in each, and move questions between them.',
    payload: z.strictObject({
      order: QuestionReorderPayloadSchema,
      moved: z.array(z.strictObject({ id: IdSchema, from: IdSchema })).default([]),
      confirmed: ConfirmedSchema
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  duplicateQuestion: {
    description: 'Copy a question as a draft right below it, without its answers.',
    payload: RowSchema,
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;
