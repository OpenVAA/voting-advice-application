import { PROJECT_FORMAT } from '@openvaa/app-shared';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { AGENTS_DIR, PROJECT_SCHEMA_FILE } from './docs-scripts.config';
import { projectSchema } from './generate-project-schema';

describe('the published schema of the project file', () => {
  it('is the one of the current format; if not, run `yarn workspace @openvaa/docs generate:project-schema`', async () => {
    expect(JSON.parse(await readFile(PROJECT_SCHEMA_FILE, 'utf-8'))).toEqual(projectSchema());
  });
});

describe('the guide for AI agents', () => {
  it('explains every collection, question type, category type and nomination shape', async () => {
    const guide = await readFile(join(AGENTS_DIR, 'openvaa-project.instructions.md'), 'utf-8');
    const { elections, question_categories, questions } = PROJECT_FORMAT.collections;
    const terms = [
      ...Object.keys(PROJECT_FORMAT.collections),
      ...[elections.fields.nomination_shape, question_categories.fields.category_type, questions.fields.type].flatMap(
        ({ values }) => values!
      )
    ];
    expect(terms.filter((term) => !guide.includes(`\`${term}\``))).toEqual([]);
  });
});
