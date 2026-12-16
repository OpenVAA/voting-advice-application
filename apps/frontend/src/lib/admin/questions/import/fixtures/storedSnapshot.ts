import { parseQuestionInterchange, questionInterchangeFromStoredRows } from '@openvaa/app-shared';
import allQuestionTypes from '../../../../../../../../packages/app-shared/src/data/interchange/fixtures/allQuestionTypes.v1.json';
import type {
  AdminQuestionEditorRow,
  InterchangeCategory,
  InterchangeQuestion,
  QuestionInterchange,
  StoredQuestionCategoryRow,
  StoredQuestionRow
} from '@openvaa/app-shared';
import type { ImportStoredSnapshot } from '#lib/admin/questions/import/importPlan.type.ts';

/**
 * Test data for the import planner: a stored snapshot built from an interchange document as the database would hold it, and the document its export gives.
 */

/** The interchange fixture with every question type, read from `@openvaa/app-shared`. */
export function allQuestionTypesDocument(): QuestionInterchange {
  const parsed = parseQuestionInterchange(structuredClone(allQuestionTypes));
  if (!parsed.success) throw new Error('allQuestionTypes.v1.json does not parse');
  return parsed.data;
}

/** What {@link storedSnapshot} reads besides the document. */
export type StoredSnapshotOptions = {
  /** The locales of the export. */
  locales?: ReadonlyArray<string>;
  /** Stored columns that differ from the document's values, by question external id. */
  questionColumns?: Record<string, Partial<AdminQuestionEditorRow>>;
  /** Stored columns that differ from the document's values, by category external id. */
  categoryColumns?: Record<string, Partial<StoredQuestionCategoryRow>>;
};

/** The snapshot of a document's rows and the document their export gives. */
export type StoredSnapshotFixture = { snapshot: ImportStoredSnapshot; exported: QuestionInterchange };

/**
 * Store a document's items as rows and read them back as an import snapshot, with deterministic uuids and versions that carry microseconds. The snapshot's interchange items are the export of those rows, so a file written from `exported` is an unchanged export.
 * @param doc - The document whose items are stored.
 * @param options - The export's locales and the stored columns that differ from the document.
 * @returns The snapshot and the export.
 */
export function storedSnapshot(doc: QuestionInterchange, options: StoredSnapshotOptions = {}): StoredSnapshotFixture {
  const elections = idMap(3, scopeIds(doc, 'elections'));
  const constituencies = idMap(4, scopeIds(doc, 'constituencies'));
  const categoryIds = idMap(
    1,
    doc.question_categories.map(({ external_id }) => external_id)
  );

  const categoryRows: Array<StoredQuestionCategoryRow> = doc.question_categories.map((item) => ({
    ...sharedColumns(item, categoryIds.get(item.external_id)!, elections, constituencies),
    category_type: item.category_type ?? 'opinion',
    ...options.categoryColumns?.[item.external_id]
  }));

  const editorRows: Array<AdminQuestionEditorRow> = doc.questions.map((item, index) => ({
    id: uuid(2, index),
    external_id: item.external_id,
    name: item.name ?? null,
    short_name: item.short_name ?? null,
    info: item.info ?? null,
    election_ids: references(item.elections, elections),
    constituency_ids: references(item.constituencies, constituencies),
    entity_type: item.entity_type ?? null,
    sort_order: item.sort_order ?? null,
    draft: item.draft ?? false,
    updated_at: version(500 + index),
    category_id: categoryIds.get(item.category)!,
    type: item.type,
    choices: item.choices ?? null,
    custom_data: item.custom_data ?? null,
    allow_open: item.allow_open ?? null,
    required: item.required ?? null,
    ...options.questionColumns?.[item.external_id]
  }));
  const questionRows: Array<StoredQuestionRow> = doc.questions.map((item, index) => ({
    ...editorRows[index],
    color: item.color ?? null,
    image: null,
    subtype: item.subtype ?? null,
    settings: item.settings ?? null,
    election_rounds: item.election_rounds ?? null
  }));

  const read = questionInterchangeFromStoredRows({
    categories: categoryRows,
    questions: questionRows,
    electionExternalIds: inverse(elections),
    constituencyExternalIds: inverse(constituencies),
    locales: options.locales
  });
  if (!read.success) throw new Error(`stored rows do not export: ${JSON.stringify(read.issues)}`);
  const exported = read.data;

  return {
    exported,
    snapshot: {
      categories: exported.question_categories.map((item, index) => ({
        item,
        id: categoryRows[index].id,
        updated_at: version(index),
        draft: categoryRows[index].draft ?? false
      })),
      questions: exported.questions.map((item, index) => ({
        item,
        row: editorRows[index],
        updated_at: editorRows[index].updated_at
      })),
      scope: { elections: Object.fromEntries(elections), constituencies: Object.fromEntries(constituencies) }
    }
  };
}

/** The columns a stored category row has, from its item. */
function sharedColumns(
  item: InterchangeCategory,
  id: string,
  elections: ReadonlyMap<string, string>,
  constituencies: ReadonlyMap<string, string>
): Omit<StoredQuestionCategoryRow, 'category_type'> {
  return {
    id,
    external_id: item.external_id,
    name: item.name ?? null,
    short_name: item.short_name ?? null,
    info: item.info ?? null,
    color: item.color ?? null,
    image: null,
    sort_order: item.sort_order ?? null,
    subtype: item.subtype ?? null,
    custom_data: item.custom_data ?? null,
    draft: item.draft ?? false,
    election_ids: references(item.elections, elections),
    constituency_ids: references(item.constituencies, constituencies),
    election_rounds: item.election_rounds ?? null,
    entity_type: item.entity_type ?? null
  };
}

/** A deterministic uuid: its first digit the kind, its last group the index. */
export function uuid(kind: number, index: number): string {
  return `${kind}0000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

/** A deterministic version string with microseconds, as PostgREST delivers `updated_at`. */
export function version(index: number): string {
  return `2026-12-15T10:00:00.${String(123456 + index).padStart(6, '0')}+00:00`;
}

/** The external ids of one scope list across a document, in first-seen order. */
function scopeIds(doc: QuestionInterchange, key: 'elections' | 'constituencies'): Array<string> {
  const items: Array<InterchangeCategory | InterchangeQuestion> = [...doc.question_categories, ...doc.questions];
  return [...new Set(items.flatMap((item) => item[key] ?? []))];
}

/** A uuid for each external id. */
function idMap(kind: number, externalIds: ReadonlyArray<string>): Map<string, string> {
  return new Map(externalIds.map((externalId, index) => [externalId, uuid(kind, index)]));
}

/** A map turned around. */
function inverse(map: ReadonlyMap<string, string>): Map<string, string> {
  return new Map([...map].map(([key, value]) => [value, key]));
}

/** A scope list as stored uuids, or `null` when absent. */
function references(externalIds: ReadonlyArray<string> | undefined, map: ReadonlyMap<string, string>) {
  return externalIds ? externalIds.map((externalId) => map.get(externalId)!) : null;
}
