import type { AdminQuestionCategoryRow, AdminQuestionEditorRow, InterchangeQuestion } from '@openvaa/app-shared';
import type { ImportEditorRow, ImportStoredSnapshot } from '#lib/admin/questions/import/importPlan.type.ts';

/**
 * A merged interchange question turned back into the question editor's row shape, so the import judges a change with the editor's own semantic-diff and readiness rules instead of a second copy of them.
 */

/** A category type, or `null` when the category has none yet. */
export type ImportCategoryType = AdminQuestionCategoryRow['category_type'] | null;

/** The prefix of the `category_id` of a category the import creates, which has no row id yet. */
export const NEW_CATEGORY_PREFIX = 'new:';

/**
 * A merged question as an editor row.
 *
 * The category's external id becomes the stored category's uuid, or `new:<external_id>` for a category the import creates; the scope external ids become uuids through the snapshot, an id the project lacks being left out (the planner reports it as `unresolved_reference`). Settings stay in `custom_data`, where the editor row holds them. The row id and version are the stored row's, absent for a create, and an absent status is a draft. The inputs are not changed: lists and objects are copied.
 * @param merged - The merged question, validated by the document schema.
 * @param storedRow - The stored question's editor row, or `undefined` for a create.
 * @param snapshot - The stored rows, for the category and scope uuids.
 * @returns The editor row.
 */
export function toEditorRow(
  merged: InterchangeQuestion,
  storedRow: AdminQuestionEditorRow | undefined,
  snapshot: ImportStoredSnapshot
): ImportEditorRow {
  const category = snapshot.categories.find(({ item }) => item.external_id === merged.category);
  return {
    ...(storedRow ? { id: storedRow.id, updated_at: storedRow.updated_at } : {}),
    external_id: merged.external_id,
    name: copy(merged.name) ?? null,
    short_name: copy(merged.short_name) ?? null,
    info: copy(merged.info) ?? null,
    election_ids: uuids(merged.elections, snapshot.scope.elections),
    constituency_ids: uuids(merged.constituencies, snapshot.scope.constituencies),
    entity_type: copy(merged.entity_type) ?? null,
    sort_order: merged.sort_order ?? null,
    draft: merged.draft ?? storedRow?.draft ?? true,
    category_id: category ? category.id : `${NEW_CATEGORY_PREFIX}${merged.category}`,
    type: merged.type,
    choices: copy(merged.choices) ?? null,
    custom_data: copy(merged.custom_data) ?? null,
    allow_open: merged.allow_open ?? null,
    required: merged.required ?? null
  };
}

/**
 * The category type a question's category has after the import: the file's category when the file has a row for it, else the stored one.
 * @param externalId - The category's external id.
 * @param snapshot - The stored rows.
 * @param fileCategories - The file's categories, merged with their stored rows.
 * @returns The category type, or `null` for a category neither has, such as one the import creates because a question names it, or a new one without a type.
 */
export function categoryTypeOf(
  externalId: string,
  snapshot: ImportStoredSnapshot,
  fileCategories: ReadonlyArray<{ external_id: string; category_type?: AdminQuestionCategoryRow['category_type'] }>
): ImportCategoryType {
  const fileCategory = fileCategories.find((category) => category.external_id === externalId);
  if (fileCategory) return fileCategory.category_type ?? null;
  return snapshot.categories.find(({ item }) => item.external_id === externalId)?.item.category_type ?? null;
}

/** A scope list's uuids, leaving out ids the project lacks; `null` (all) when the list is absent. */
function uuids(externalIds: ReadonlyArray<string> | undefined, map: Readonly<Record<string, string>>) {
  if (!externalIds) return null;
  return externalIds.flatMap((externalId) => (Object.hasOwn(map, externalId) ? [map[externalId]] : []));
}

/** A deep copy of a JSON value, so the row never shares an object with its inputs. */
function copy<TValue>(value: TValue): TValue {
  return value === undefined ? value : structuredClone(value);
}
