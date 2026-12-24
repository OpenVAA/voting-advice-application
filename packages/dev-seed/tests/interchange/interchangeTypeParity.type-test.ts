/**
 * Compile-time parity of the question interchange format with the database.
 *
 * This file is only type-checked, never executed: the `-test.ts` suffix keeps it out of vitest's include glob, and `packages/dev-seed/tsconfig.json` includes `tests/**`, so `yarn workspace @openvaa/dev-seed typecheck` checks it.
 *
 * - `@openvaa/data`'s question, category and entity types, which the format's enums are built from, equal the database enums in both directions, so a new enum value is a type error here until the data package names it, and the format cannot name a value the database refuses.
 * - A generated `questions` / `question_categories` row is assignable to the stored-row type the export mapper reads, so a renamed or retyped column is a type error here.
 * - Every key of the Admin App's interchange rows (`AdminQuestionInterchangeRow`, `AdminQuestionCategoryInterchangeRow`) is a column of its table, and every column the database lets be null the row lets be null, so a renamed, dropped or newly nullable column is a type error here.
 */

import type {
  AdminQuestionCategoryInterchangeRow,
  AdminQuestionInterchangeRow,
  StoredQuestionCategoryRow,
  StoredQuestionRow
} from '@openvaa/app-shared';
import type { EntityType, QuestionCategoryType, QuestionType } from '@openvaa/data';
import type { Enums, Tables } from '@openvaa/supabase-types';

/** `true` when `A` and `B` are mutually assignable. */
type Equal<TA, TB> = [TA] extends [TB] ? ([TB] extends [TA] ? true : false) : false;

/** Compiles only when given `true`. */
type Assert<TValue extends true> = TValue;

/** `true` when every key of `TRow` that the database row `TTable` lets be null `TRow` also lets be null. */
type NullableKept<TRow, TTable> = [
  {
    [TKey in keyof TRow & keyof TTable]: null extends TTable[TKey] ? (null extends TRow[TKey] ? never : TKey) : never;
  }[keyof TRow & keyof TTable]
] extends [never]
  ? true
  : false;

export type QuestionTypesMatch = Assert<Equal<QuestionType, Enums<'question_type'>>>;
export type CategoryTypesMatch = Assert<Equal<QuestionCategoryType, Enums<'category_type'>>>;
export type EntityTypesMatch = Assert<Equal<EntityType, Enums<'entity_type'>>>;

export type StoredQuestionRowMatches = Assert<Tables<'questions'> extends StoredQuestionRow ? true : false>;
export type StoredCategoryRowMatches = Assert<
  Tables<'question_categories'> extends StoredQuestionCategoryRow ? true : false
>;

export type AdminQuestionRowHasNoExtraKeys = Assert<
  Equal<Exclude<keyof AdminQuestionInterchangeRow, keyof Tables<'questions'>>, never>
>;
export type AdminCategoryRowHasNoExtraKeys = Assert<
  Equal<Exclude<keyof AdminQuestionCategoryInterchangeRow, keyof Tables<'question_categories'>>, never>
>;
export type AdminQuestionRowKeepsNullable = Assert<NullableKept<AdminQuestionInterchangeRow, Tables<'questions'>>>;
export type AdminCategoryRowKeepsNullable = Assert<
  NullableKept<AdminQuestionCategoryInterchangeRow, Tables<'question_categories'>>
>;
