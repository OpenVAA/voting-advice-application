import { allQuestionTypesDocument, storedSnapshot } from './storedSnapshot';
import type { QuestionInterchange } from '@openvaa/app-shared';
import type { CheckedReply } from '#lib/admin/collections/import/importPlan.type.ts';
import type { QuestionImportContext } from '#lib/admin/questions/import/importPlan.type.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';
import type { ActionResult } from '$app/forms';
import type { StoredSnapshotFixture, StoredSnapshotOptions } from './storedSnapshot';

/**
 * Test data for the import dialog: the fixture document stored and exported, import files written from it with edits, and the replies of the check and commit actions.
 */

/** The page the fixtures' action replies answer from. */
const ACTION_LOCATION = '/admin/questions';

/** The locales of the import fixtures, default first. */
export const IMPORT_LOCALES: ReadonlyArray<string> = ['en', 'fi', 'sv'];

/**
 * The fixture document with every question type, stored and read back as a snapshot.
 * @param options - Stored columns that differ from the document.
 * @returns The snapshot and its export.
 */
export function importFixture(options: Omit<StoredSnapshotOptions, 'locales'> = {}): StoredSnapshotFixture {
  return storedSnapshot(allQuestionTypesDocument(), { locales: IMPORT_LOCALES, ...options });
}

/** A JSON value with question items that tests edit freely. */
export type EditableDocument = QuestionInterchange & {
  questions: Array<Record<string, unknown> & QuestionInterchange['questions'][number]>;
};

/**
 * A copy of an exported document with an edit applied.
 * @param exported - The export.
 * @param edit - Changes the copy in place.
 * @returns The edited copy.
 */
export function editedDocument(exported: QuestionInterchange, edit: (doc: EditableDocument) => void): EditableDocument {
  const doc = structuredClone(exported) as EditableDocument;
  edit(doc);
  return doc;
}

/**
 * A JSON import file of a document.
 * @param doc - The document, or any value.
 * @param name - The file name.
 * @returns The file.
 */
export function jsonFile(doc: unknown, name = 'questions.json'): File {
  return new File([JSON.stringify(doc)], name, { type: 'application/json' });
}

/** The question whose choice label a test changes, which then needs confirmation when it has answers. */
export const ANSWERED_QUESTION = 'fx-q-ordinal';

/** Change the first choice label of the answered question in English. */
export function relabelAnswered(doc: EditableDocument): void {
  const question = doc.questions.find(({ external_id }) => external_id === ANSWERED_QUESTION)!;
  const choices = question.choices as Array<{ label: Record<string, string> }>;
  choices[0].label = { ...choices[0].label, en: 'Strongly disagree, relabelled' };
}

/** Rename the first question in English. */
export function renameFirst(doc: EditableDocument): void {
  const question = doc.questions[0];
  question.name = { ...question.name, en: 'Renamed in the file' };
}

/** Add a new question to the first category. */
export function addQuestion(doc: EditableDocument): void {
  doc.questions.push({
    external_id: 'fx-q-new',
    type: 'text',
    category: doc.question_categories[0].external_id,
    name: { en: 'A new question' }
  } as EditableDocument['questions'][number]);
}

/** Point the first question at an election the project lacks, an error the planner finds. */
export function unknownElection(doc: EditableDocument): void {
  doc.questions[0].elections = ['fx-election-missing'];
}

/** Give the second question a type the format lacks, an error the parse finds. */
export function unknownType(doc: EditableDocument): void {
  doc.questions[1].type = 'notAType' as EditableDocument['questions'][number]['type'];
}

/**
 * The reply of `checkImport` for a snapshot.
 * @param fixture - The stored snapshot.
 * @param counts - The answer counts by question external id.
 * @returns The action result.
 */
export function checkedReply(
  fixture: Pick<StoredSnapshotFixture, 'snapshot'>,
  counts: Record<string, AnswerTotal | null> = {}
): ActionResult {
  return {
    type: 'success',
    status: 200,
    location: ACTION_LOCATION,
    data: { type: 'checked', stored: storedRowsOf(fixture, counts) }
  };
}

/**
 * The stored rows that a check answers for a snapshot.
 * @param fixture - The stored snapshot.
 * @param counts - The answer counts by question external id.
 */
export function storedRowsOf(
  { snapshot: { categories, questions, scope, unservedLocales } }: Pick<StoredSnapshotFixture, 'snapshot'>,
  counts: Record<string, AnswerTotal | null> = {}
): CheckedReply['stored'] {
  const context: QuestionImportContext = {
    scope,
    counts,
    answersFit: {},
    categories: categories.map(({ id, draft }) => ({ id, draft })),
    editorRows: questions.map(({ editorRow }) => editorRow)
  };
  return {
    items: {
      question_categories: categories.map(({ item, updated_at }) => ({ item, updated_at })),
      questions: questions.map(({ item, editorRow }) => ({ item, updated_at: editorRow.updated_at }))
    },
    references: scope,
    unservedLocales: [...(unservedLocales ?? [])],
    context
  };
}

/**
 * The reply of a successful `commitImport`.
 * @param counts - The counts the server reports.
 * @returns The action result.
 */
export function importedReply(counts: Partial<{ created: number; updated: number }> = {}): ActionResult {
  return {
    type: 'success',
    status: 200,
    location: ACTION_LOCATION,
    data: { type: 'imported', created: 0, updated: 1, ...counts }
  };
}

/**
 * A refused action reply.
 * @param status - The HTTP status.
 * @param data - The reply's data.
 * @returns The action result.
 */
export function failureReply(status: number, data: Record<string, unknown>): ActionResult {
  return { type: 'failure', status, data, location: ACTION_LOCATION };
}
