/**
 * The settings pages on the server: which groups a user is given, what a save sends to the database and what each answer of it becomes.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, loadSettingsGroup, saveSettings } from './settingsPages';
import type { SettingsWriter } from './settingsPages';

const PROJECT = {
  name: 'Vote',
  open_for_voters: false,
  locales: ['en', 'fi'],
  default_locale: 'en',
  status: 'active' as const
};
const OPINION = '11111111-1111-4111-8111-111111111111';
const ADMIN = { admitted: true, permissions: null };

let stored: unknown;

function writerWith(overrides: Partial<Record<keyof SettingsWriter, unknown>> = {}): SettingsWriter {
  return {
    getStoredSettings: vi.fn(async () => ({ type: 'success', settings: stored })),
    getProjectSettings: vi.fn(async () => ({ type: 'success', project: PROJECT })),
    getNominatedTypes: vi.fn(async () => ({
      type: 'success',
      nominated: { candidate: true, organization: false, alliance: false }
    })),
    listCollectionRows: vi.fn(async () => ({ type: 'success', rows: [{ id: 'group-1', name: { en: 'North' } }] })),
    listQuestionsAndCategories: vi.fn(async () => ({
      type: 'success',
      categories: [{ id: OPINION, category_type: 'opinion', draft: false }],
      questions: [
        { id: 'q-1', name: { en: 'One' }, category_id: OPINION, draft: false },
        { id: 'q-2', name: { en: 'Two' }, category_id: OPINION, draft: true }
      ]
    })),
    getEnabledFeatures: vi.fn(async () => ({ type: 'success', features: ['llm'] })),
    getPrimaryHost: vi.fn(async () => ({ type: 'failure' })),
    getProjectEntitlements: vi.fn(async () => ({ type: 'failure' })),
    projectId: 'project-1',
    saveAppSettings: vi.fn(async () => ({ type: 'saved' })),
    saveProjectSettings: vi.fn(async () => ({ type: 'saved' })),
    ...overrides
  } as unknown as SettingsWriter;
}

/** The form of a group as its page posts it, with some values edited. */
async function formOf(writer: SettingsWriter, id: string, edited: Record<string, unknown>): Promise<FormData> {
  const { version } = (await loadSettingsGroup(writer, ADMIN, id))!;
  const members = JSON.parse(version) as Array<{ path: Array<string>; value?: unknown }>;
  const form = new FormData();
  form.set('expectedVersion', version);
  form.set(
    'values',
    JSON.stringify({ ...Object.fromEntries(members.map(({ path, value }) => [path.join('.'), value])), ...edited })
  );
  return form;
}

/** Every value of the matching group. */
const MATCHING = {
  'matching.minimumAnswers': 5,
  'matching.organizationMatching': 'impute',
  'matching.distanceMetric': 'manhattan',
  'matching.questionWeights': 'none',
  'entities.hideIfMissingAnswers.candidate': true,
  'entities.hideIfMissingAnswers.organization': false
};

beforeEach(() => {
  stored = { contestantApp: { nominations: { limit: 3 } } };
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

describe('loadSettings', () => {
  it('counts the stored settings of each group and tells what contradicts', async () => {
    stored = { matching: { minimumAnswers: 3, organizationMatching: 'guess' } };
    const groups = (await loadSettings(writerWith(), ADMIN))!;
    expect(groups.find(({ id }) => id === 'matching')).toEqual({
      id: 'matching',
      changed: 2,
      warnings: [
        { field: 'matching.organizationMatching', message: 'adminApp.settings.warnings.unusable' },
        {
          field: 'matching.minimumAnswers',
          message: 'adminApp.settings.warnings.minimumAnswers',
          params: { count: 1 }
        }
      ]
    });
    expect(groups.find(({ id }) => id === 'results')?.warnings).toMatchObject([
      { field: 'results.sections', message: 'adminApp.settings.warnings.noOrganizations' }
    ]);
  });

  it('leaves out the project’s own settings for a user who may not edit them', async () => {
    const groups = (await loadSettings(writerWith(), { admitted: true, permissions: ['project.edit_app_settings'] }))!;
    expect(groups.map(({ id }) => id)).not.toContain('project');
    expect(groups.map(({ id }) => id)).toContain('matching');
  });

  it('reads nothing for a user who is not admitted, and refuses one without any permission', async () => {
    const writer = writerWith();
    expect(await loadSettings(writer, { admitted: false })).toBeNull();
    expect(writer.getStoredSettings).not.toHaveBeenCalled();
    await expect(loadSettings(writer, { admitted: true, permissions: [] })).rejects.toMatchObject({ status: 403 });
  });
});

describe('loadSettingsGroup', () => {
  it('answers 404 for no such group and 403 without its permission', async () => {
    await expect(loadSettingsGroup(writerWith(), ADMIN, 'nothing')).rejects.toMatchObject({ status: 404 });
    await expect(
      loadSettingsGroup(writerWith(), { admitted: true, permissions: ['project.edit_app_settings'] }, 'project')
    ).rejects.toMatchObject({ status: 403 });
  });

  it('shows what the account’s administrator sets beside the project’s own settings, a failed read of it included', async () => {
    const data = await loadSettingsGroup(writerWith(), ADMIN, 'project');
    expect(data?.account).toEqual({ status: 'active', features: ['llm'], host: null });
  });

  describe('the time the plan gives the apps', () => {
    const PAST = '2020-01-01T00:00:00Z';
    const FUTURE = '2999-01-01T00:00:00Z';
    const NEITHER = { voters: false, contestants: false };

    async function timeOverOf(id: string, answer: unknown): Promise<unknown> {
      const writer = writerWith({ getProjectEntitlements: vi.fn(async () => answer) });
      return (await loadSettingsGroup(writer, ADMIN, id))?.timeOver;
    }

    it.each([
      [PAST, PAST, false, { voters: true, contestants: true }],
      [PAST, PAST, true, { voters: false, contestants: true }],
      [FUTURE, FUTURE, false, NEITHER],
      [null, null, false, NEITHER]
    ])('is over by the dates: voters %s, contestants %s, protected %s', async (voters, contestants, held, timeOver) => {
      const entitlements = { voters_close_at: voters, contestants_close_at: contestants, protected: held };
      for (const id of ['project', 'access'])
        expect(await timeOverOf(id, { type: 'success', entitlements })).toEqual(timeOver);
    });

    it('is not over when the read fails or is refused, and is not read for another group', async () => {
      expect(await timeOverOf('project', { type: 'failure' })).toEqual(NEITHER);
      expect(await timeOverOf('access', { type: 'forbidden' })).toEqual(NEITHER);
      const writer = writerWith();
      expect((await loadSettingsGroup(writer, ADMIN, 'matching'))?.timeOver).toEqual(NEITHER);
      expect(writer.getProjectEntitlements).not.toHaveBeenCalled();
    });
  });

  it.each(['project', 'matching'])('reads the rows of a group once: %s', async (id) => {
    const writer = writerWith();
    await loadSettingsGroup(writer, ADMIN, id);
    expect(writer.getStoredSettings).toHaveBeenCalledOnce();
    expect(writer.getProjectSettings).toHaveBeenCalledTimes(id === 'project' ? 1 : 0);
  });
});

describe('saveSettings', () => {
  it('sends the one change with every value the form was loaded with', async () => {
    const writer = writerWith();
    const form = await formOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 8 });
    expect(await saveSettings(writer, 'matching', form, ['en'])).toEqual({ type: 'saved' });
    expect(writer.saveAppSettings).toHaveBeenCalledExactlyOnceWith(
      Object.keys(MATCHING).map((key) => ({ path: key.split('.') })),
      [{ path: ['matching', 'minimumAnswers'], value: 8 }]
    );
  });

  it('leaves alone a setting that somebody else changed and the form does not post', async () => {
    const writer = writerWith();
    const form = new FormData();
    form.set(
      'expectedVersion',
      JSON.stringify([
        { path: ['name'], value: 'Vote' },
        { path: ['open_for_voters'], value: true }
      ])
    );
    form.set('values', JSON.stringify({ name: 'Vote 2027' }));
    expect(await saveSettings(writer, 'project', form, ['en'])).toEqual({ type: 'saved' });
    expect(writer.saveProjectSettings).toHaveBeenCalledExactlyOnceWith(
      { name: 'Vote', open_for_voters: true },
      { name: 'Vote 2027' }
    );
  });

  it('writes nothing when nothing changed or a value is refused', async () => {
    const writer = writerWith();
    expect(await saveSettings(writer, 'matching', await formOf(writer, 'matching', MATCHING), ['en'])).toEqual({
      type: 'saved'
    });
    const form = await formOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 0 });
    expect(await saveSettings(writer, 'matching', form, ['en'])).toMatchObject({
      status: 422,
      data: { type: 'invalid', errors: [{ field: 'matching.minimumAnswers', code: 'tooSmall' }] }
    });
    expect(writer.saveAppSettings).not.toHaveBeenCalled();
  });

  it('answers the values stored now when somebody else changed the group', async () => {
    const writer = writerWith({ saveAppSettings: vi.fn(async () => ({ type: 'changed' })) });
    const form = await formOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 8 });
    stored = { matching: { minimumAnswers: 6 } };
    const reply = await saveSettings(writer, 'matching', form, ['en']);
    expect(reply).toMatchObject({ status: 409, data: { type: 'changed' } });
    expect(JSON.parse((reply as { data: { version: string } }).data.version)[0]).toEqual({
      path: ['matching', 'minimumAnswers'],
      value: 6
    });
  });

  it('refuses a form that expects other settings than the group’s', async () => {
    const writer = writerWith();
    const form = await formOf(writer, 'matching', MATCHING);
    expect(await saveSettings(writer, 'header', form, ['en'])).toMatchObject({ status: 400 });
    form.set('expectedVersion', '{');
    expect(await saveSettings(writer, 'matching', form, ['en'])).toMatchObject({ status: 400 });
  });

  it('answers a save past the contestant limit as one of its own', async () => {
    const writer = writerWith({ saveAppSettings: vi.fn(async () => ({ type: 'contestant-limit' })) });
    const form = await formOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 8 });
    expect(await saveSettings(writer, 'matching', form, ['en'])).toMatchObject({
      status: 422,
      data: { type: 'contestant-limit' }
    });
  });

  it('answers 403 when the database refuses the caller', async () => {
    const writer = writerWith({ saveProjectSettings: vi.fn(async () => ({ type: 'forbidden' })) });
    const form = await formOf(writer, 'project', { open_for_voters: true });
    expect(await saveSettings(writer, 'project', form, ['en'])).toMatchObject({ status: 403 });
  });

  it('answers the languages the project then has', async () => {
    const writer = writerWith();
    const form = await formOf(writer, 'languages', { locales: ['fi'], default_locale: 'fi' });
    expect(await saveSettings(writer, 'languages', form, ['en', 'fi'])).toEqual({
      type: 'saved',
      locales: { defaultLocale: 'fi', locales: ['fi'] }
    });
    expect(writer.saveProjectSettings).toHaveBeenCalledExactlyOnceWith(
      { locales: ['en', 'fi'], default_locale: 'en' },
      { locales: ['fi'], default_locale: 'fi' }
    );
  });
});
