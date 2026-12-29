/** @vitest-environment node */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isChangeableByPrograms, PROGRAM_SETTINGS } from './programSettings';
import { SETTINGS_GROUPS } from './settingsFields';

/** The names each trigger of the database lets a program change, in the order of the file: the project's columns, then the app settings. */
function admittedByDatabase(): Array<Array<string>> {
  const url = new URL('../../../../../supabase/supabase/schema/533-program-changes.sql', import.meta.url);
  const lists = readFileSync(url, 'utf8').matchAll(/c_allowed constant text\[\] := ARRAY\[([^\]]*)\]/g);
  return [...lists].map(([, list]) => [...list.matchAll(/'([^']+)'/g)].map(([, name]) => name));
}

describe('PROGRAM_SETTINGS', () => {
  it('names the settings that the database lets a program change', () => {
    const [project, app] = admittedByDatabase();
    // The version of the row changes with every write of it.
    expect(new Set(project)).toEqual(new Set([...PROGRAM_SETTINGS.project, 'updated_at']));
    expect(app).toEqual(PROGRAM_SETTINGS.app);
  });
});

describe('isChangeableByPrograms', () => {
  it('holds back the groups that decide who gets in, whom voters write to and what is kept or recorded of them', () => {
    const heldBack = SETTINGS_GROUPS.filter((group) => !isChangeableByPrograms(group)).map(({ id }) => id);
    expect(heldBack).toEqual([
      'project',
      'contact',
      'privacy',
      'access',
      'answer-saving',
      'notifications',
      'survey',
      'analytics'
    ]);
  });
});
