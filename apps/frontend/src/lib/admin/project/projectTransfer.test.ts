/**
 * The example project file that the documentation site serves to AI agents: it imports into an empty project without an error, whatever the import's rules become.
 */

import { parseImportJson, PROJECT_FORMAT } from '@openvaa/app-shared';
import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { PROJECT_TRANSFER } from './projectTransfer';
import type { ImportStoredRows } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ProjectImportContext } from './projectRules';

const EXAMPLE = join(import.meta.dirname, '../../../../../docs/static/agents/openvaa-project.example.json');
const LOCALES = ['en', 'fi'];

const context: ProjectImportContext = {
  entities: {
    elections: {},
    questions: {},
    reached: { candidate: [], organization: [] },
    modes: { candidate: [], organization: [] },
    mayConfirm: { entities: false, nominations: false },
    nominated: [],
    parties: {}
  },
  questions: { counts: {}, categories: [], editorRows: [], scope: { elections: {}, constituencies: {} } }
};

const EMPTY_PROJECT: ImportStoredRows = {
  items: Object.fromEntries(Object.keys(PROJECT_FORMAT.collections).map((name) => [name, []])),
  references: {},
  context
};

describe('the example project file for AI agents', () => {
  it('has a row in every collection and imports into an empty project without a problem', () => {
    const example = JSON.parse(readFileSync(EXAMPLE, 'utf-8'));
    for (const name of Object.keys(PROJECT_FORMAT.collections)) expect(example[name], name).not.toHaveLength(0);

    const parsed = parseImportJson(PROJECT_FORMAT, example, { locales: LOCALES });
    if (!parsed.success) throw new Error(JSON.stringify(parsed.issues));
    expect(parsed.issues).toEqual([]);

    const plan = PROJECT_TRANSFER.plan({
      patch: parsed.patch,
      checked: { stored: EMPTY_PROJECT },
      locales: LOCALES,
      defaultLocale: 'en'
    });
    expect(plan.rows.flatMap(({ issues }) => issues)).toEqual([]);
    expect(new Set(plan.rows.map(({ outcome }) => outcome))).toEqual(new Set(['create']));
    expect(plan.fileNotices).toEqual([]);
  });
});
