/** Stand-ins for the writers of the projects that a copy reads and writes, and of the rows they hold. */

import { vi } from 'vitest';
import { copyProject } from './projectCopy';
import type { AdminWriter, CollectionRow } from '#lib/api/adminWriter.ts';
import type { ProjectCopyPart } from './projectCopy';

const VERSION = '2026-12-24T10:00:00+00:00';

type QuestionRow = Record<string, unknown> & { id: string; external_id: string | null };

/** What a stand-in project holds. */
export type Content = {
  locales?: Array<string>;
  rows?: Record<string, Array<CollectionRow>>;
  categories?: Array<QuestionRow>;
  questions?: Array<QuestionRow>;
  settings?: Record<string, unknown>;
  texts?: Record<string, Record<string, string>>;
};

/** A writer of a project with the content given. A column that a row lacks is read as null. */
export function projectWriter({
  locales = ['en', 'fi'],
  rows = {},
  categories = [],
  questions = [],
  settings = {},
  texts = {}
}: Content) {
  function scope(table: string) {
    return (rows[table] ?? []).map(({ id, external_id }) => ({ id, external_id }));
  }
  return {
    getProjectSettings: vi.fn(async () => ({ type: 'success', project: { locales, default_locale: locales[0] } })),
    getStoredSettings: vi.fn(async () => ({ type: 'success', settings })),
    getStoredCustomization: vi.fn(async () => ({
      type: 'success',
      customization: { translationOverrides: texts },
      version: VERSION
    })),
    listCollectionRows: vi.fn(async (table: string, columns: ReadonlyArray<string>) => ({
      type: 'success',
      rows: (rows[table] ?? []).map((stored) => ({
        ...Object.fromEntries(columns.map((column) => [column, null])),
        ...structuredClone(stored)
      }))
    })),
    listNominationRows: vi.fn(async () => ({ type: 'success', rows: [] })),
    listQuestionInterchangeRows: vi.fn(async () => ({
      type: 'success',
      categories: structuredClone(categories),
      questions: structuredClone(questions),
      imageCount: 0
    })),
    listScopeExternalIds: vi.fn(async () => ({
      type: 'success',
      elections: scope('elections'),
      constituencies: scope('constituencies')
    })),
    getQuestionAnswerCounts: vi.fn(async () => ({ type: 'success', counts: new Map() })),
    questionAnswersFit: vi.fn(async () => ({ type: 'success', fits: {} })),
    getEntityReach: vi.fn(async () => ({
      type: 'success',
      reach: { modes: { candidate: [], organization: [] }, reached: [] }
    })),
    callerMayOnProject: vi.fn(async () => true),
    importProject: vi.fn(async (_commit: { items: Record<string, Array<Record<string, unknown>>> }) => ({
      type: 'imported',
      created: 1,
      updated: 0,
      codes: []
    })),
    saveAppSettings: vi.fn(async () => ({ type: 'saved' })),
    saveTextOverrides: vi.fn(async () => ({ type: 'saved' }))
  };
}

/** A stored row of a collection. */
export function row(prefix: string, external_id: string | null, values: Record<string, unknown> = {}): CollectionRow {
  return { id: `${prefix}-${external_id}`, external_id, updated_at: VERSION, ...values };
}

/** A published opinion category with every column that is read of one. */
export function categoryRow(prefix: string, external_id: string, values: Record<string, unknown> = {}): QuestionRow {
  return { ...sharedColumns(prefix, external_id), category_type: 'opinion', ...values };
}

/** A published yes-or-no question of a category, with every column that is read of one. */
export function questionRow(
  prefix: string,
  external_id: string | null,
  category: string,
  values: Record<string, unknown> = {}
): QuestionRow {
  return {
    ...sharedColumns(prefix, external_id),
    category_id: `${prefix}-${category}`,
    type: 'boolean',
    choices: null,
    allow_open: null,
    required: null,
    settings: null,
    ...values
  };
}

function sharedColumns(prefix: string, external_id: string | null): QuestionRow {
  return {
    ...row(prefix, external_id),
    name: { en: `The ${external_id}`, fi: `Se ${external_id}` },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: null,
    draft: false,
    color: null,
    subtype: null,
    custom_data: null,
    election_rounds: null
  };
}

/** The rows of a structure with one constituency group. */
export const GROUPS = {
  constituency_groups: [row('from', 'towns', { name: { en: 'Towns' }, constituency_ids: [] })]
};

/** Copy parts from one stand-in to another. */
export function copy(source: object, target: object, ...parts: Array<ProjectCopyPart>) {
  return copyProject({ source: source as AdminWriter, target: target as AdminWriter, parts });
}
