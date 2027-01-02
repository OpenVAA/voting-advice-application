/**
 * The settings pages on the server: which groups a user is given, what a save sends to the database and what each answer of it becomes.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAllSettings, saveSettings, saveSettingsGroups } from './settingsPages';
import type { StoredMember } from '#lib/admin/settings/settingsForm.ts';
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
    saveSettingsTogether: vi.fn(async () => ({ type: 'saved' })),
    ...overrides
  } as unknown as SettingsWriter;
}

/** An edit of a group as its page sends it, over the settings the page was loaded with. */
async function editOf(writer: SettingsWriter, id: string, edited: Record<string, unknown>) {
  const { groups } = (await loadAllSettings(writer, ADMIN))!;
  const { version } = groups.find((group) => group.id === id)!;
  const expected = JSON.parse(version) as Array<StoredMember>;
  const values = Object.fromEntries(expected.map(({ path, value }) => [path.join('.'), value]));
  return { expected, values: { ...values, ...edited } };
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

describe('loadAllSettings', () => {
  it('gives every group with its stored members and the stored values the app does not take', async () => {
    stored = { matching: { minimumAnswers: 3, organizationMatching: 'guess' } };
    const data = (await loadAllSettings(writerWith(), ADMIN))!;
    const matching = data.groups.find(({ id }) => id === 'matching')!;
    expect(matching.unusable).toEqual(['matching.organizationMatching']);
    expect(JSON.parse(matching.version)[0]).toEqual({ path: ['matching', 'minimumAnswers'], value: 3 });
    expect(data.values['matching.minimumAnswers']).toBe(3);
    expect(data.facts).toMatchObject({ opinionQuestions: 1, constituencyGroups: { 'group-1': { en: 'North' } } });
  });

  it('leaves out the project’s own settings, and what its account sets, for a user who may not edit them', async () => {
    const writer = writerWith();
    const data = (await loadAllSettings(writer, { admitted: true, permissions: ['project.edit_app_settings'] }))!;
    expect(data.groups.map(({ id }) => id)).not.toContain('project');
    expect(data.groups.map(({ id }) => id)).toContain('matching');
    expect(data.account).toBeNull();
    expect(writer.getProjectSettings).not.toHaveBeenCalled();
  });

  it('reads nothing for a user who is not admitted, and refuses one without any permission', async () => {
    const writer = writerWith();
    expect(await loadAllSettings(writer, { admitted: false })).toBeNull();
    expect(writer.getStoredSettings).not.toHaveBeenCalled();
    await expect(loadAllSettings(writer, { admitted: true, permissions: [] })).rejects.toMatchObject({ status: 403 });
  });

  it('shows what the account’s administrator sets, a failed read of it included, and reads each store once', async () => {
    const writer = writerWith();
    const data = await loadAllSettings(writer, ADMIN);
    expect(data?.account).toEqual({ status: 'active', features: ['llm'], host: null });
    expect(writer.getStoredSettings).toHaveBeenCalledOnce();
    expect(writer.getProjectSettings).toHaveBeenCalledOnce();
  });

  describe('the time the plan gives the apps', () => {
    const PAST = '2020-01-01T00:00:00Z';
    const FUTURE = '2999-01-01T00:00:00Z';
    const NEITHER = { voters: false, contestants: false };

    async function timeOverOf(answer: unknown): Promise<unknown> {
      const writer = writerWith({ getProjectEntitlements: vi.fn(async () => answer) });
      return (await loadAllSettings(writer, ADMIN))?.timeOver;
    }

    it.each([
      [PAST, PAST, false, { voters: true, contestants: true }],
      [PAST, PAST, true, { voters: false, contestants: true }],
      [FUTURE, FUTURE, false, NEITHER],
      [null, null, false, NEITHER]
    ])('is over by the dates: voters %s, contestants %s, protected %s', async (voters, contestants, held, timeOver) => {
      const entitlements = { voters_close_at: voters, contestants_close_at: contestants, protected: held };
      expect(await timeOverOf({ type: 'success', entitlements })).toEqual(timeOver);
    });

    it('is not over when the read fails or is refused', async () => {
      expect(await timeOverOf({ type: 'failure' })).toEqual(NEITHER);
      expect(await timeOverOf({ type: 'forbidden' })).toEqual(NEITHER);
    });
  });
});

describe('saveSettingsGroups', () => {
  async function editsOf(writer: SettingsWriter, edits: Record<string, Record<string, unknown>>) {
    return Promise.all(
      Object.entries(edits).map(async ([group, edited]) => ({ group, ...(await editOf(writer, group, edited)) }))
    );
  }

  it('sends the changes of both kinds in one call, each with what its group was loaded with', async () => {
    const writer = writerWith();
    const edits = await editsOf(writer, {
      project: { open_for_voters: true },
      matching: { ...MATCHING, 'matching.minimumAnswers': 8 }
    });
    expect(await saveSettingsGroups(writer, edits, ['en'])).toEqual({ type: 'saved' });
    expect(writer.saveSettingsTogether).toHaveBeenCalledExactlyOnceWith(
      {
        expected: edits.find(({ group }) => group === 'matching')!.expected,
        changes: [{ path: ['matching', 'minimumAnswers'], value: 8 }]
      },
      { expected: expect.objectContaining({ open_for_voters: false }), changes: { open_for_voters: true } }
    );
  });

  it('leaves out a kind, and a group, that nothing changed in', async () => {
    const writer = writerWith();
    const edits = await editsOf(writer, { project: { open_for_voters: true }, matching: MATCHING });
    await saveSettingsGroups(writer, edits, ['en']);
    expect(writer.saveSettingsTogether).toHaveBeenCalledExactlyOnceWith(null, expect.anything());
  });

  it('writes nothing when nothing changed, a value of any group is refused, or a group is named twice', async () => {
    const writer = writerWith();
    expect(await saveSettingsGroups(writer, await editsOf(writer, { matching: MATCHING }), ['en'])).toEqual({
      type: 'saved'
    });
    const edits = await editsOf(writer, {
      project: { open_for_voters: true },
      matching: { ...MATCHING, 'matching.minimumAnswers': -1 }
    });
    expect(await saveSettingsGroups(writer, edits, ['en'])).toMatchObject({
      status: 422,
      data: { type: 'invalid', errors: [{ field: 'matching.minimumAnswers' }] }
    });
    expect(await saveSettingsGroups(writer, [edits[0], edits[0]], ['en'])).toMatchObject({ status: 400 });
    expect(await saveSettingsGroups(writer, [], ['en'])).toMatchObject({ status: 400 });
    expect(writer.saveSettingsTogether).not.toHaveBeenCalled();
  });

  it('answers the values stored now of every group of the save when somebody else changed one', async () => {
    const writer = writerWith({ saveSettingsTogether: vi.fn(async () => ({ type: 'changed' })) });
    const edits = await editsOf(writer, {
      project: { open_for_voters: true },
      matching: { ...MATCHING, 'matching.minimumAnswers': 8 }
    });
    stored = { matching: { minimumAnswers: 6 } };
    const reply = await saveSettingsGroups(writer, edits, ['en']);
    expect(reply).toMatchObject({ status: 409, data: { type: 'changed' } });
    const { versions } = (reply as unknown as { data: { versions: Record<string, string> } }).data;
    expect(Object.keys(versions)).toEqual(['project', 'matching']);
    expect(JSON.parse(versions.matching)[0]).toEqual({ path: ['matching', 'minimumAnswers'], value: 6 });
  });

  it('answers the contestant limit, a refusal of the caller and the languages the project then has', async () => {
    const limit = writerWith({ saveSettingsTogether: vi.fn(async () => ({ type: 'contestant-limit' })) });
    const edit = { ...MATCHING, 'matching.minimumAnswers': 8 };
    expect(await saveSettingsGroups(limit, await editsOf(limit, { matching: edit }), ['en'])).toMatchObject({
      status: 422,
      data: { type: 'contestant-limit' }
    });
    const refused = writerWith({ saveSettingsTogether: vi.fn(async () => ({ type: 'forbidden' })) });
    expect(await saveSettingsGroups(refused, await editsOf(refused, { matching: edit }), ['en'])).toMatchObject({
      status: 403
    });
    const writer = writerWith();
    const languages = await editsOf(writer, { languages: { locales: ['fi'], default_locale: 'fi' } });
    expect(await saveSettingsGroups(writer, languages, ['en', 'fi'])).toEqual({
      type: 'saved',
      routing: { defaultLocale: 'fi', locales: ['fi'] }
    });
  });
});

describe('saveSettings', () => {
  it('sends the one change with every value the form was loaded with', async () => {
    const writer = writerWith();
    const edit = await editOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 8 });
    expect(await saveSettings(writer, 'matching', edit, ['en'])).toEqual({ type: 'saved' });
    expect(writer.saveAppSettings).toHaveBeenCalledExactlyOnceWith(
      Object.keys(MATCHING).map((key) => ({ path: key.split('.') })),
      [{ path: ['matching', 'minimumAnswers'], value: 8 }]
    );
  });

  it('leaves alone a setting that somebody else changed and the edit does not name', async () => {
    const writer = writerWith();
    const edit = {
      expected: [
        { path: ['name'], value: 'Vote' },
        { path: ['open_for_voters'], value: true }
      ],
      values: { name: 'Vote 2027' }
    };
    expect(await saveSettings(writer, 'project', edit, ['en'])).toEqual({ type: 'saved' });
    expect(writer.saveProjectSettings).toHaveBeenCalledExactlyOnceWith(
      { name: 'Vote', open_for_voters: true },
      { name: 'Vote 2027' }
    );
  });

  it('writes nothing when nothing changed or a value is refused', async () => {
    const writer = writerWith();
    expect(await saveSettings(writer, 'matching', await editOf(writer, 'matching', MATCHING), ['en'])).toEqual({
      type: 'saved'
    });
    const edit = await editOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 0 });
    expect(await saveSettings(writer, 'matching', edit, ['en'])).toMatchObject({
      status: 422,
      data: { type: 'invalid', errors: [{ field: 'matching.minimumAnswers', code: 'tooSmall' }] }
    });
    expect(writer.saveAppSettings).not.toHaveBeenCalled();
  });

  it('answers the values stored now when somebody else changed the group', async () => {
    const writer = writerWith({ saveAppSettings: vi.fn(async () => ({ type: 'changed' })) });
    const edit = await editOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 8 });
    stored = { matching: { minimumAnswers: 6 } };
    const reply = await saveSettings(writer, 'matching', edit, ['en']);
    expect(reply).toMatchObject({ status: 409, data: { type: 'changed' } });
    expect(JSON.parse((reply as { data: { version: string } }).data.version)[0]).toEqual({
      path: ['matching', 'minimumAnswers'],
      value: 6
    });
  });

  it('refuses an edit that expects other settings than the group’s', async () => {
    const writer = writerWith();
    const edit = await editOf(writer, 'matching', MATCHING);
    expect(await saveSettings(writer, 'header', edit, ['en'])).toMatchObject({ status: 400 });
  });

  it('answers a save past the contestant limit as one of its own', async () => {
    const writer = writerWith({ saveAppSettings: vi.fn(async () => ({ type: 'contestant-limit' })) });
    const edit = await editOf(writer, 'matching', { ...MATCHING, 'matching.minimumAnswers': 8 });
    expect(await saveSettings(writer, 'matching', edit, ['en'])).toMatchObject({
      status: 422,
      data: { type: 'contestant-limit' }
    });
  });

  it('answers 403 when the database refuses the caller', async () => {
    const writer = writerWith({ saveProjectSettings: vi.fn(async () => ({ type: 'forbidden' })) });
    const edit = await editOf(writer, 'project', { open_for_voters: true });
    expect(await saveSettings(writer, 'project', edit, ['en'])).toMatchObject({ status: 403 });
  });

  it('answers the languages the project then has', async () => {
    const writer = writerWith();
    const edit = await editOf(writer, 'languages', { locales: ['fi'], default_locale: 'fi' });
    expect(await saveSettings(writer, 'languages', edit, ['en', 'fi'])).toEqual({
      type: 'saved',
      routing: { defaultLocale: 'fi', locales: ['fi'] }
    });
    expect(writer.saveProjectSettings).toHaveBeenCalledExactlyOnceWith(
      { locales: ['en', 'fi'], default_locale: 'en' },
      { locales: ['fi'], default_locale: 'fi' }
    );
  });
});
