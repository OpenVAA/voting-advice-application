/** @vitest-environment node */
import { describe, expect, it, vi } from 'vitest';
import { SETTINGS_GROUPS } from '#lib/admin/settings/settingsFields.ts';
import { describeSettings, previewSettingsAdvice, readSettings } from './settingsReading';
import type { SettingsWriter } from './settingsPages';

const PROJECT = {
  name: 'First',
  open_for_voters: false,
  status: 'active',
  default_locale: 'en',
  locales: ['en', 'fi']
};

/** A plan that leaves out hiding the credit line. */
const WITHOUT_HIDE_CREDIT = { getAllowedFeatures: { type: 'success', features: ['branding'] } };

/** A writer of a project with these stored settings, with content and nominations of its own unless `reads` says otherwise. */
function writerOf(settings: unknown, reads: Partial<Record<keyof SettingsWriter, unknown>> = {}): SettingsWriter {
  const answers = {
    getStoredSettings: { type: 'success', settings },
    getNominatedTypes: { type: 'success', nominated: { candidate: true, organization: true, alliance: true } },
    listCollectionRows: { type: 'success', rows: [] },
    listQuestionsAndCategories: { type: 'success', questions: [], categories: [] },
    getProjectSettings: { type: 'success', project: PROJECT },
    getAllowedFeatures: { type: 'success', features: null },
    getProjectEntitlements: { type: 'success', entitlements: {} },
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

  it('names the setting that has no effect under the plan', async () => {
    expect(await readSettings(writerOf({}, WITHOUT_HIDE_CREDIT), 'header')).toMatchObject({
      warnings: [{ setting: 'footer.showCredit', message: 'adminApp.common.notInPlan.hide_credit' }]
    });
    expect(await readSettings(writerOf({}), 'header')).toMatchObject({ warnings: [] });
  });

  it('answers the values when the plan cannot be read', async () => {
    const writer = writerOf({}, { getAllowedFeatures: { type: 'failure' } });
    expect(await readSettings(writer, 'header')).toMatchObject({ type: 'read', warnings: [] });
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

describe('previewSettingsAdvice', () => {
  it('tells what a change of the languages leads to', async () => {
    const advice = await previewSettingsAdvice(writerOf({}), 'languages', { locales: ['fi'], default_locale: 'fi' });
    expect(advice).toEqual({
      after: { locales: ['fi'], default_locale: 'fi' },
      warnings: [],
      effects: expect.arrayContaining([
        'adminApp.settings.effects.localeRemoved',
        'adminApp.settings.effects.defaultLocale'
      ])
    });
  });

  it('tells what the changed values contradict', async () => {
    const advice = await previewSettingsAdvice(writerOf({}), 'matching', { 'matching.minimumAnswers': 9 });
    expect(advice).toMatchObject({
      after: { 'matching.minimumAnswers': 9 },
      warnings: [{ setting: 'matching.minimumAnswers', message: 'adminApp.settings.warnings.minimumAnswers' }],
      effects: []
    });
  });

  it('reads null as the default', async () => {
    const [stored, initial] = await Promise.all([
      previewSettingsAdvice(writerOf({ matching: { minimumAnswers: 9 } }), 'matching', {
        'matching.minimumAnswers': null
      }),
      readSettings(writerOf({}), 'matching')
    ]);
    expect(initial).toMatchObject({ values: stored?.after });
  });

  it('keeps the languages that a change of a text leaves out', async () => {
    const settings = { notifications: { voterApp: { show: true, title: { en: 'Hi' }, content: { en: 'Text' } } } };
    const advice = await previewSettingsAdvice(writerOf(settings), 'notifications', {
      'notifications.voterApp.title': { fi: 'Hei' }
    });
    expect(advice?.after['notifications.voterApp.title']).toEqual({ en: 'Hi', fi: 'Hei' });
  });

  it('tells which settings have no effect under the plan', async () => {
    const advice = await previewSettingsAdvice(writerOf({}, WITHOUT_HIDE_CREDIT), 'header', {
      'footer.showCredit': false
    });
    expect(advice?.warnings).toEqual([
      { setting: 'footer.showCredit', message: 'adminApp.common.notInPlan.hide_credit' }
    ]);
  });

  it.each([
    ['active', {}, 'open'],
    ['suspended', {}, 'openSuspended'],
    ['active', { voters_close_at: '2020-01-01T00:00:00Z' }, 'openTimeOver']
  ])('tells what opening a project leads to: %s, %o', async (status, entitlements, effect) => {
    const writer = writerOf(
      {},
      {
        getProjectSettings: { type: 'success', project: { ...PROJECT, status } },
        getProjectEntitlements: {
          type: 'success',
          entitlements: { voters_close_at: null, contestants_close_at: null, protected: false, ...entitlements }
        }
      }
    );
    const advice = await previewSettingsAdvice(writer, 'project', { open_for_voters: true });
    expect(advice?.effects).toEqual([`adminApp.settings.effects.${effect}`]);
  });

  it('answers nothing for an unknown group, a value a save refuses or a failed read', async () => {
    const change = { 'matching.minimumAnswers': 9 };
    expect(await previewSettingsAdvice(writerOf({}), 'other', change)).toBeUndefined();
    expect(await previewSettingsAdvice(writerOf({}), 'languages', { locales: null })).toBeUndefined();
    const failure = { type: 'failure' };
    for (const method of ['getStoredSettings', 'getProjectSettings'])
      expect(await previewSettingsAdvice(writerOf({}, { [method]: failure }), 'matching', change)).toBeUndefined();
  });
});
