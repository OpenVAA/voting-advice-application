/** @vitest-environment node */
import { describe, expect, it, vi } from 'vitest';
import { SETTINGS_GROUPS } from '#lib/admin/settings/settingsFields.ts';
import { describeSettings, readSettings } from './settingsReading';
import type { SettingsWriter } from './settingsPages';

/** A writer of a project with these stored settings, with content and nominations of its own unless `reads` says otherwise. */
function writerOf(settings: unknown, reads: Partial<Record<keyof SettingsWriter, unknown>> = {}): SettingsWriter {
  const answers = {
    getStoredSettings: { type: 'success', settings },
    getNominatedTypes: { type: 'success', nominated: { candidate: true, organization: true, alliance: true } },
    listCollectionRows: { type: 'success', rows: [] },
    listQuestionsAndCategories: { type: 'success', questions: [], categories: [] },
    getProjectSettings: { type: 'success', project: { name: 'First', open_for_voters: false, status: 'active' } },
    ...reads
  };
  return Object.fromEntries(
    Object.entries(answers).map(([name, answer]) => [name, vi.fn(async () => answer)])
  ) as unknown as SettingsWriter;
}

describe('describeSettings', () => {
  it('describes every group and field of the Settings pages', () => {
    const groups = describeSettings();
    expect(groups.map(({ id }) => id)).toEqual(SETTINGS_GROUPS.map(({ id }) => id));
    expect(groups.flatMap(({ settings }) => settings)).toHaveLength(SETTINGS_GROUPS.flatMap((g) => g.fields).length);
  });

  it('gives a setting its words, its values and its default', () => {
    const setting = describeSettings()
      .flatMap(({ settings }) => settings)
      .find(({ key }) => key === 'matching.minimumAnswers');
    expect(setting).toMatchObject({
      type: 'number',
      min: 1,
      default: expect.any(Number),
      label: 'adminApp.settings.fields.matching.minimumAnswers'
    });
  });
});

describe('describeSettings for a program', () => {
  it('says which groups it may change', () => {
    const changeable = describeSettings().filter((group) => group.changeable);
    expect(changeable.map(({ id }) => id)).toContain('matching');
    expect(changeable.map(({ id }) => id)).not.toContain('access');
  });
});

describe('readSettings', () => {
  it('answers the values in effect, and which of them are the project’s own', async () => {
    const read = await readSettings(writerOf({ matching: { minimumAnswers: 9 } }), 'matching');
    expect(read).toMatchObject({
      type: 'read',
      values: { 'matching.minimumAnswers': 9, 'matching.distanceMetric': expect.any(String) },
      changed: ['matching.minimumAnswers'],
      unusable: []
    });
  });

  it('answers the default for a stored value the app does not take, and names it', async () => {
    const read = await readSettings(writerOf({ matching: { minimumAnswers: 'many' } }), 'matching');
    expect(read).toMatchObject({
      values: { 'matching.minimumAnswers': expect.any(Number) },
      unusable: ['matching.minimumAnswers']
    });
  });

  it('answers the warnings of the group alone', async () => {
    const read = await readSettings(writerOf({ matching: { minimumAnswers: 9 } }), 'matching');
    expect(read).toMatchObject({
      warnings: [{ setting: 'matching.minimumAnswers', message: 'adminApp.settings.warnings.minimumAnswers' }]
    });
  });

  it('answers the project’s own columns, without reading the app settings', async () => {
    const writer = writerOf({});
    expect(await readSettings(writer, 'project')).toMatchObject({
      type: 'read',
      values: { name: 'First', open_for_voters: false }
    });
    expect(writer.getStoredSettings).not.toHaveBeenCalled();
  });

  it('tells a group there is none of from a read that failed', async () => {
    expect(await readSettings(writerOf({}), 'other')).toEqual({ type: 'unknownGroup' });
    const failure = { type: 'failure' };
    expect(await readSettings(writerOf({}, { getStoredSettings: failure }), 'matching')).toEqual(failure);
    expect(await readSettings(writerOf({}, { getProjectSettings: failure }), 'project')).toEqual(failure);
  });
});
