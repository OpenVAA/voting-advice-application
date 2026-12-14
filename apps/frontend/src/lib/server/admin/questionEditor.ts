/**
 * The question editor's server logic: the load, the version-guarded save with the server's own semantic re-check, and the create. The edit and create routes call these with the admin's own writer.
 */

import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormError, QuestionFormModel } from '#lib/admin/questions/questionForm.ts';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/** The writer methods the editor calls. */
export type QuestionEditorWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'getQuestionForEditor'
  | 'listQuestionCategories'
  | 'questionAnswerCounts'
  | 'lastQuestionSortOrder'
  | 'createQuestion'
  | 'saveQuestion'
>;

/** The elections and constituencies a question's scope may name. */
export type EditorScope = {
  elections: ReadonlyArray<{ id: string }>;
  constituencies: ReadonlyArray<{ id: string }>;
};

/** The candidates' and parties' answers to a question, or `null` when they could not be counted. */
export type AnswerTotals = { candidates: number; parties: number } | null;

/** What the editor page is loaded with. */
export type EditorLoad =
  | {
      type: 'ok';
      question: AdminQuestionEditorRow | null;
      categories: Array<AdminQuestionCategoryRow>;
      counts: AnswerTotals;
      initialCategoryId: string | null;
    }
  | { type: 'not-found' }
  | { type: 'failure' };

/** The answer to a save, with the HTTP status it is sent with. */
export type EditorReply =
  | { status: 200; body: { type: 'saved'; version: string; movedTo: string | null } }
  | { status: 400; body: { type: 'malformed' } }
  | { status: 422; body: { type: 'invalid'; errors: Array<QuestionFormError>; values: QuestionFormModel } }
  | { status: 409; body: { type: 'changed'; current: AdminQuestionEditorRow; counts: AnswerTotals } }
  | { status: 409; body: { type: 'confirm'; changes: Array<SemanticChange>; counts: AnswerTotals } }
  | { status: 403 | 404 | 409 | 400 | 500; body: { type: 'refused'; reason: QuestionRefusal } };

/** The answer to a create, with the HTTP status it is sent with. */
export type CreateReply =
  | { status: 303; body: { type: 'created'; id: string } }
  | Exclude<EditorReply, { body: { type: 'saved' | 'changed' | 'confirm' } }>;

/** Options shared by a save and a create. */
interface PostOptions {
  writer: QuestionEditorWriter;
  form: FormData;
  locales: ReadonlyArray<string>;
  defaultLocale: string;
  scope: EditorScope;
}

/**
 * Load the editor.
 * @param options - The writer, the question id or `null` for a new question, and the `category` query parameter.
 * @returns The load.
 */
export async function loadQuestionEditor(options: {
  writer: QuestionEditorWriter;
  questionId: string | null;
  categoryParam: string | null;
}): Promise<EditorLoad> {
  throw new Error(`Not implemented: ${typeof options}`);
}

/**
 * Save an edit.
 * @param options - The writer, the question id, the posted form, the locales and the scope choices.
 * @returns The reply.
 */
export async function saveQuestionEdit(options: PostOptions & { id: string }): Promise<EditorReply> {
  throw new Error(`Not implemented: ${typeof options}`);
}

/**
 * Create a question.
 * @param options - The writer, the posted form, the locales and the scope choices.
 * @returns The reply.
 */
export async function createQuestionFromForm(options: PostOptions): Promise<CreateReply> {
  throw new Error(`Not implemented: ${typeof options}`);
}
