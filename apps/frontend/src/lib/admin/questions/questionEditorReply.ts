import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionConfirmation } from '#lib/admin/questions/import/importPlan.type.ts';
import type { QuestionFormError, QuestionFormModel } from '#lib/admin/questions/questionForm.ts';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * What the Commands `saveQuestion` and `createQuestion` answer about an edit, which the form reads.
 *
 * - `saved`: the new version, or the stored one when nothing changed, the category the question moved to, if it did, and how many other questions' choices were saved with it.
 * - `malformed`: the form could not be read, or the Command's schema refused what was read.
 * - `invalid`: the field errors and the values given.
 * - `changed`: the question was written since the page read it; the row and the counts as they now are.
 * - `confirm`: the save changes what stored answers mean, or the wording they were given to, and was not confirmed; the changes, the reworded texts, the counts and how many questions they are of.
 * - `notReady`: the question is published and the save would take something its publish required; what it would lack.
 * - `refused`: the reason the write was refused.
 */
export type QuestionEditorReplyBody =
  | { type: 'saved'; version: string; movedTo: string | null; sharedCount: number }
  | { type: 'malformed' }
  | { type: 'invalid'; errors: Array<QuestionFormError>; values: QuestionFormModel }
  | { type: 'changed'; current: AdminQuestionEditorRow; counts: AnswerTotal | null }
  | ({ type: 'confirm' } & QuestionConfirmation)
  | { type: 'notReady'; reasons: Array<ReadinessReason> }
  | { type: 'refused'; reason: QuestionRefusal };
