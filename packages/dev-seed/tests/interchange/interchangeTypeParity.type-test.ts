/**
 * Compile-time parity of the question interchange format with the database.
 *
 * This file is only type-checked, never executed: the `-test.ts` suffix keeps it out of vitest's include glob, and `packages/dev-seed/tsconfig.json` includes `tests/**`, so `yarn workspace @openvaa/dev-seed typecheck` checks it.
 *
 * - The format's question, category and entity type lists equal the database enums in both directions, so a new enum value is a type error here until the format names it, and the format cannot name a value the database refuses.
 * - A generated `questions` / `question_categories` row is assignable to the stored-row type the export mapper reads, so a renamed or retyped column is a type error here.
 */

import type {
  INTERCHANGE_CATEGORY_TYPES,
  INTERCHANGE_ENTITY_TYPES,
  INTERCHANGE_QUESTION_TYPES,
  StoredQuestionCategoryRow,
  StoredQuestionRow
} from '@openvaa/app-shared';
import type { Enums, Tables } from '@openvaa/supabase-types';

/** `true` when `A` and `B` are mutually assignable. */
type Equal<TA, TB> = [TA] extends [TB] ? ([TB] extends [TA] ? true : false) : false;

/** Compiles only when given `true`. */
type Assert<TValue extends true> = TValue;

export type QuestionTypesMatch = Assert<Equal<(typeof INTERCHANGE_QUESTION_TYPES)[number], Enums<'question_type'>>>;
export type CategoryTypesMatch = Assert<Equal<(typeof INTERCHANGE_CATEGORY_TYPES)[number], Enums<'category_type'>>>;
export type EntityTypesMatch = Assert<Equal<(typeof INTERCHANGE_ENTITY_TYPES)[number], Enums<'entity_type'>>>;

export type StoredQuestionRowMatches = Assert<Tables<'questions'> extends StoredQuestionRow ? true : false>;
export type StoredCategoryRowMatches = Assert<
  Tables<'question_categories'> extends StoredQuestionCategoryRow ? true : false
>;
