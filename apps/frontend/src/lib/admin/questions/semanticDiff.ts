import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormModel, QuestionType } from './questionForm';

/** A category type. */
export type CategoryType = AdminQuestionCategoryRow['category_type'];

/** What kind of change to a question alters what its stored answers mean. */
export type SemanticChangeCode =
  'type' | 'categoryType' | 'choiceLabel' | 'choiceValue' | 'choiceRemoved' | 'choiceAdded' | 'bounds' | 'scope';

/** The order the changes are listed in. */
export const SEMANTIC_CHANGE_ORDER: ReadonlyArray<SemanticChangeCode> = [];

/** One change that alters what stored answers mean, as raw data. */
export type SemanticChange =
  | { code: 'type'; from: QuestionType; to: QuestionType }
  | { code: 'categoryType'; from: CategoryType; to: CategoryType }
  | { code: 'choiceLabel'; position: number; id: string | number; label: Record<string, string> | string }
  | { code: 'choiceValue'; position: number; id: string | number; from: number | null; to: number | null }
  | { code: 'choiceRemoved'; id: string | number; label: Record<string, string> | string }
  | { code: 'choiceAdded'; count: number }
  | { code: 'bounds'; type: QuestionType; keys: Array<string> }
  | { code: 'scope'; parts: Array<'elections' | 'constituencies' | 'entityTypes'> };

/** What a diff compares. */
export interface SemanticDiffInput {
  stored: AdminQuestionEditorRow;
  storedCategoryType: CategoryType;
  model: QuestionFormModel;
  targetCategoryType: CategoryType;
  locales: ReadonlyArray<string>;
  defaultLocale: string;
}

export function semanticDiff(input: SemanticDiffInput): Array<SemanticChange> {
  throw new Error(`not implemented ${input}`);
}

export function needsConfirmation(changes: ReadonlyArray<SemanticChange>, answerTotal: number | null): boolean {
  throw new Error(`not implemented ${changes} ${answerTotal}`);
}
