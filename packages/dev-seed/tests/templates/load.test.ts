/**
 * `load` and `load-served` template shape tests.
 *
 * The two templates seed the synthetic election of the load test: thousands of candidates with nominations in one election, the opinion questions the candidate journey answers and an info category with a long text for the profile autosave. They are seeded on a hosted project with the service-role key, so these cases hold the properties that make that safe: the row counts, the external id prefix teardown filters on, no portrait upload, no auth or storage-configuration row, and, for `load-served`, no settings row.
 *
 * contract: pure I/O. The templates are run through the pipeline in memory; no Supabase client is created.
 */

import { describe, expect, it } from 'vitest';
import { runPipeline } from '../../src/pipeline';
import { validateTemplate } from '../../src/template/schema';
import { BUILT_IN_OVERRIDES, BUILT_IN_TEMPLATES } from '../../src/templates';
import { MINIMAL_BASE_APP_SETTINGS } from '../../src/templates/e2e/perm/shared';
import {
  LOAD_CANDIDATE_COUNT,
  LOAD_OPINION_QUESTION_COUNT,
  loadServedTemplate,
  loadTemplate
} from '../../src/templates/load';
import type { Template } from '../../src/template/types';

const PREFIX = 'load_';

type Rows = Record<string, Array<Record<string, unknown>>>;

function emit(name: 'load' | 'load-served'): Rows {
  return runPipeline(BUILT_IN_TEMPLATES[name], BUILT_IN_OVERRIDES[name] ?? {});
}

function questionsIn(output: Rows, category: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  return output.questions.filter(
    (row) => (row.category as { external_id?: string } | undefined)?.external_id === category?.external_id
  );
}

function nonEmptyTables(output: Rows): Array<string> {
  return Object.entries(output)
    .filter(([, rows]) => rows.length > 0)
    .map(([table]) => table);
}

describe.each([
  ['load', loadTemplate],
  ['load-served', loadServedTemplate]
] as Array<['load' | 'load-served', Template]>)('%s template', (name, template) => {
  const output = emit(name);

  it('is registered as a built-in with no overrides', () => {
    expect(BUILT_IN_TEMPLATES[name]).toBe(template);
    expect(BUILT_IN_OVERRIDES[name]).toBeUndefined();
  });

  it('passes validateTemplate without throwing', () => {
    expect(() => validateTemplate(template)).not.toThrow();
  });

  it('turns portraits off and leaves the project, its openness and the locales alone', () => {
    expect(template.portraits).toBe(false);
    expect(template.externalIdPrefix).toBe(PREFIX);
    expect('projectId' in template).toBe(false);
    expect('openForVoters' in template).toBe(false);
    expect(template.generateTranslationsForAllLocales).toBe(false);
  });

  it('emits 5000 candidates, each with one nomination in the one election and constituency', () => {
    expect(LOAD_CANDIDATE_COUNT).toBe(5000);
    expect(output.candidates).toHaveLength(LOAD_CANDIDATE_COUNT);
    expect(output.elections).toHaveLength(1);
    expect(output.constituency_groups).toHaveLength(1);
    expect(output.constituencies).toHaveLength(1);
    const candidateNominations = output.nominations.filter((row) => row.candidate != null);
    expect(candidateNominations).toHaveLength(LOAD_CANDIDATE_COUNT);
    const nominated = new Set(candidateNominations.map((row) => JSON.stringify(row.candidate)));
    expect(nominated.size).toBe(LOAD_CANDIDATE_COUNT);
  });

  it('emits 20 Likert-5 opinion questions and an info category with a long and a short text', () => {
    expect(LOAD_OPINION_QUESTION_COUNT).toBe(20);
    const categories = output.question_categories;
    const opinionCategory = categories.find((row) => row.category_type === 'opinion');
    const infoCategory = categories.find((row) => row.category_type === 'info');
    expect(categories).toHaveLength(2);
    const opinions = questionsIn(output, opinionCategory);
    expect(opinions).toHaveLength(LOAD_OPINION_QUESTION_COUNT);
    for (const question of opinions) {
      expect(question.type).toBe('singleChoiceOrdinal');
      expect(question.choices).toHaveLength(5);
    }
    const info = questionsIn(output, infoCategory);
    expect(info).toHaveLength(2);
    expect(info.every((question) => question.type === 'text')).toBe(true);
    expect(info.filter((question) => (question.custom_data as { longText?: boolean } | null)?.longText)).toHaveLength(
      1
    );
    expect(output.questions).toHaveLength(LOAD_OPINION_QUESTION_COUNT + 2);
  });

  it('prefixes every emitted external id with `load_`', () => {
    const offenders: Array<string> = [];
    for (const table of nonEmptyTables(output)) {
      for (const row of output[table]) {
        if (typeof row.external_id !== 'string' || !row.external_id.startsWith(PREFIX)) {
          offenders.push(`${table}: ${String(row.external_id)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('emits no auth, account, project or storage_config row', () => {
    const tables = nonEmptyTables(output);
    expect(tables).not.toContain('accounts');
    expect(tables).not.toContain('projects');
    expect(tables).not.toContain('storage_config');
    expect(tables.some((table) => table.startsWith('auth'))).toBe(false);
  });
});

describe('load template settings', () => {
  it('writes one settings row that opens the Contestant App for editing', () => {
    const rows = emit('load').app_settings;
    expect(rows).toHaveLength(1);
    const settings = rows[0].settings as typeof MINIMAL_BASE_APP_SETTINGS;
    expect(settings).toEqual(MINIMAL_BASE_APP_SETTINGS);
    expect(settings.access).toMatchObject({ contestantApp: true, underMaintenance: false, contestantEditing: 'open' });
    expect(Object.keys(settings.contestantApp.servedEntityTypes)).toEqual(['candidate']);
  });
});

describe('load-served template', () => {
  it('is the load template with no settings row', () => {
    const { app_settings: servedSettings, ...served } = loadServedTemplate;
    const { app_settings: loadSettings, ...load } = loadTemplate;
    expect(served).toEqual(load);
    expect(loadSettings?.fixed).toHaveLength(1);
    expect(servedSettings).toEqual({ count: 0 });
    expect(emit('load-served').app_settings ?? []).toHaveLength(0);
  });
});
