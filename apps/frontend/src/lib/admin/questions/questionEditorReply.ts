import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormError, QuestionFormModel } from '#lib/admin/questions/questionForm.ts';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * What the question editor's `save` action answers, which the server sends and the form reads.
 *
 * - `saved`: the new version, or the stored one when nothing changed, and the category the question moved to, if it did.
 * - `malformed`: a post no form of the editor could have sent, a missing version included.
 * - `invalid`: the field errors and the posted values.
 * - `changed`: the question was written since the page read it; the row and the counts as they now are.
 * - `confirm`: the save changes what stored answers mean and was not confirmed; the changes and the counts.
 * - `notReady`: the question is published and the save would leave it lacking what its publish required; the readiness reasons.
 * - `refused`: the reason the write was refused.
 */
export type QuestionEditorReplyBody =
  | { type: 'saved'; version: string; movedTo: string | null }
  | { type: 'malformed' }
  | { type: 'invalid'; errors: Array<QuestionFormError>; values: QuestionFormModel }
  | { type: 'changed'; current: AdminQuestionEditorRow; counts: AnswerTotal | null }
  | { type: 'confirm'; changes: Array<SemanticChange>; counts: AnswerTotal | null }
  | { type: 'notReady'; reasons: Array<ReadinessReason> }
  | { type: 'refused'; reason: QuestionRefusal };
