/**
 * `toBulkImportItems` — a parsed question interchange document as `bulk_import` items.
 *
 * Covers the shared fixture: one item per category and question in document order, references as `{ external_id }` objects in the document's order, absent keys left absent, and no `project_id` or `id` on any item.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseQuestionInterchange } from './parseQuestionInterchange';
import { toBulkImportItems } from './toBulkImportItems';
import type { QuestionInterchange } from './questionInterchange.schema';

const parsed = parseQuestionInterchange(
  JSON.parse(readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8'))
);
if (!parsed.success) throw new Error('The shared fixture does not parse');
const doc: QuestionInterchange = parsed.data;

describe('toBulkImportItems', () => {
  const items = toBulkImportItems(doc);

  it('answers one item per category and question, in document order', () => {
    expect(items.question_categories.map(({ external_id }) => external_id)).toEqual(
      doc.question_categories.map(({ external_id }) => external_id)
    );
    expect(items.questions.map(({ external_id }) => external_id)).toEqual(
      doc.questions.map(({ external_id }) => external_id)
    );
  });

  it('gives a question its category as { external_id }', () => {
    items.questions.forEach((item, index) =>
      expect(item.category).toEqual({ external_id: doc.questions[index].category })
    );
  });

  it('gives elections and constituencies as lists of { external_id }, in the document order', () => {
    const economy = items.question_categories.find(({ external_id }) => external_id === 'fx-cat-economy');
    expect(economy?.elections).toEqual([{ external_id: 'fx-el-2027' }, { external_id: 'fx-el-2031' }]);
    expect(economy?.constituencies).toEqual([{ external_id: 'fx-co-north' }, { external_id: 'fx-co-south' }]);
    const other = items.question_categories.find(({ external_id }) => external_id === 'fx-cat-other');
    expect(other?.constituencies).toEqual([]);
    const ranking = items.questions.find(({ external_id }) => external_id === 'fx-q-ranking');
    expect(ranking?.elections).toEqual([{ external_id: 'fx-el-2031' }]);
  });

  it('carries every other key as it is and leaves an absent key absent', () => {
    doc.question_categories.forEach((category, index) => {
      const { elections, constituencies, ...rest } = items.question_categories[index];
      expect(rest).toEqual(
        Object.fromEntries(Object.entries(category).filter(([key]) => key !== 'elections' && key !== 'constituencies'))
      );
      expect(elections === undefined).toBe(category.elections === undefined);
      expect(constituencies === undefined).toBe(category.constituencies === undefined);
    });
    const text = items.questions.find(({ external_id }) => external_id === 'fx-q-text');
    expect(text).not.toHaveProperty('elections');
    expect(text).not.toHaveProperty('choices');
    expect(text).not.toHaveProperty('draft');
  });

  it('puts no project_id or id on any item', () => {
    for (const item of [...items.question_categories, ...items.questions]) {
      expect(item).not.toHaveProperty('project_id');
      expect(item).not.toHaveProperty('id');
    }
  });
});
