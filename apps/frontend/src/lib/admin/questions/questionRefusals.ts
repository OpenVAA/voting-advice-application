/**
 * The message the question editor shows for each way a question write can be refused. The message is chosen by the refusal type alone, so no database text can reach the page.
 */

import type { CreateQuestionOutcome, SaveQuestionOutcome } from '#lib/api/adminWriter.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';

/** A refusal of a question create or save. `changed`, a write by someone else since the question was read, `notReady` and `unconfirmed` have replies of their own. `not-found`: the question is gone. `sharedChanged`: a question whose choices were to be saved too has changed or gone. */
export type QuestionRefusal =
  | Exclude<
      SaveQuestionOutcome['type'] | CreateQuestionOutcome['type'],
      'saved' | 'created' | 'changed' | 'notReady' | 'unconfirmed'
    >
  | 'not-found'
  | 'sharedChanged';

/**
 * The message key of a refusal.
 * @param refusal - The refusal type.
 * @returns Its key.
 */
export function questionRefusalKey(refusal: QuestionRefusal): TranslationKey {
  switch (refusal) {
    case 'answersInvalidated':
      return 'adminApp.questions.editor.refused.answers';
    case 'invalid':
      return 'adminApp.questions.editor.refused.invalid';
    case 'forbidden':
      return 'adminApp.questions.editor.refused.forbidden';
    case 'not-found':
      return 'adminApp.questions.editor.refused.deleted';
    case 'sharedChanged':
      return 'adminApp.questions.editor.refused.sharedChanged';
    case 'failure':
      return 'adminApp.questions.errors.writeFailed';
    default: {
      const unknownRefusal: never = refusal;
      throw new Error(`Not a question refusal: ${typeof unknownRefusal}`);
    }
  }
}
