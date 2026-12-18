/**
 * templateFromQuestionInterchange: a question interchange document as a dev-seed template of exactly its rows.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseQuestionInterchange } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { assertKnownRowProps } from '../../src/assertKnownRowProps';
import { templateFromQuestionInterchange } from '../../src/interchange/templateFromQuestionInterchange';
import { runPipeline } from '../../src/pipeline';
import { validateTemplate } from '../../src/template/schema';
import type { QuestionInterchange } from '@openvaa/app-shared';

const HERE = dirname(fileURLToPath(import.meta.url));
/** The shared fixture of the format, in `@openvaa/app-shared`. */
const INTERCHANGE_FIXTURE_PATH = resolve(
  HERE,
  '../../../app-shared/src/data/interchange/fixtures/allQuestionTypes.v1.json'
);

function loadFixture(): QuestionInterchange {
  const parsed = parseQuestionInterchange(JSON.parse(readFileSync(INTERCHANGE_FIXTURE_PATH, 'utf8')));
  if (!parsed.success) throw new Error(`fixture does not parse: ${JSON.stringify(parsed.issues)}`);
  return parsed.data;
}

const doc = loadFixture();
const template = templateFromQuestionInterchange(doc, { externalIdPrefix: 'ixq_' });

describe('templateFromQuestionInterchange', () => {
  it('passes validateTemplate', () => {
    expect(() => validateTemplate(template)).not.toThrow();
  });

  it('writes only the file rows: every synthetic count is 0, no settings, no portraits, no translation expansion', () => {
    for (const collection of [
      'elections',
      'constituency_groups',
      'constituencies',
      'organizations',
      'alliances',
      'factions',
      'candidates',
      'question_categories',
      'questions',
      'nominations',
      'app_settings',
      'feedback'
    ] as const) {
      expect(template[collection]?.count, collection).toBe(0);
    }
    expect(template.portraits).toBe(false);
    expect(template.generateTranslationsForAllLocales).toBe(false);
    expect(template.externalIdPrefix).toBe('ixq_');
  });

  it('keeps row external ids unprefixed for the generators to prefix', () => {
    expect(template.question_categories?.fixed?.map((row) => row.external_id)).toEqual(
      doc.question_categories.map((category) => category.external_id)
    );
    expect(template.questions?.fixed?.map((row) => row.external_id)).toEqual(
      doc.questions.map((question) => question.external_id)
    );
  });

  it('prefixes a category reference to a category in the file, and never a scope reference', () => {
    const ordinal = template.questions?.fixed?.find((row) => row.external_id === 'fx-q-ordinal');
    expect(ordinal?.category).toEqual({ external_id: 'ixq_fx-cat-economy' });
    expect(ordinal?.elections).toEqual([{ external_id: 'fx-el-2027' }]);
    expect(ordinal?.constituencies).toEqual([{ external_id: 'fx-co-north' }]);
    const economy = template.question_categories?.fixed?.find((row) => row.external_id === 'fx-cat-economy');
    expect(economy?.elections).toEqual([{ external_id: 'fx-el-2027' }, { external_id: 'fx-el-2031' }]);
    const other = template.question_categories?.fixed?.find((row) => row.external_id === 'fx-cat-other');
    expect(other?.constituencies).toEqual([]);
  });

  it('leaves a reference to a category outside the file unprefixed', () => {
    const outside = templateFromQuestionInterchange(
      {
        ...doc,
        question_categories: [],
        questions: [{ ...doc.questions[0], category: 'existing-category' }]
      },
      { externalIdPrefix: 'ixq_' }
    );
    expect(outside.questions?.fixed?.[0].category).toEqual({ external_id: 'existing-category' });
  });

  it('writes draft and custom_data as the file states them, an absent draft as a draft', () => {
    const image = template.questions?.fixed?.find((row) => row.external_id === 'fx-q-image');
    expect(image?.draft).toBe(true);
    const text = template.questions?.fixed?.find((row) => row.external_id === 'fx-q-text');
    expect(doc.questions.find((q) => q.external_id === 'fx-q-text')?.draft).toBeUndefined();
    expect(text?.draft).toBe(true);
    const published = templateFromQuestionInterchange(
      { ...doc, questions: [{ ...doc.questions[0], draft: false }] },
      { externalIdPrefix: 'ixq_' }
    );
    expect(published.questions?.fixed?.[0].draft).toBe(false);
    expect(text?.custom_data).toEqual(doc.questions.find((q) => q.external_id === 'fx-q-text')?.custom_data);
  });

  it('runs through the pipeline to rows carrying the prefix that pass Pass 0', () => {
    const rows = runPipeline(template);
    expect(rows.question_categories).toHaveLength(doc.question_categories.length);
    expect(rows.questions).toHaveLength(doc.questions.length);
    for (const row of [...rows.question_categories, ...rows.questions]) {
      expect(String(row.external_id)).toMatch(/^ixq_/);
    }
    for (const collection of ['elections', 'constituencies', 'candidates', 'organizations'] as const) {
      expect(rows[collection] ?? []).toHaveLength(0);
    }
    expect(() => assertKnownRowProps(rows)).not.toThrow();
  });
});
