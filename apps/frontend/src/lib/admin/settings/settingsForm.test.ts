import { StoredSettingsSchema } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { defaultOf, groupOf, keyOf, SETTINGS_GROUPS } from './settingsFields';
import { editedValues, initialValues, isUsable, settingChanges, storedMembersOf, valuesByKey } from './settingsForm';
import type { SettingChanges, SettingsFormOptions, SettingValues, StoredMember } from './settingsForm';

const POOL = ['en', 'fi', 'sv'];
const OPTIONS: SettingsFormOptions = {
  locales: ['en', 'fi'],
  pool: POOL,
  constituencyGroups: new Set(['group-1']),
  elections: new Set(['election-1']),
  questions: new Set(['question-1'])
};

/** What a save of a group changes, when the form has the given values instead of the ones it was filled with. */
function changesOf(id: string, stored: unknown, edited: SettingValues): SettingChanges {
  const group = groupOf(id)!;
  const before = valuesByKey(storedMembersOf(group, stored));
  return settingChanges(group, before, { ...initialValues(group, before, POOL), ...edited }, OPTIONS);
}

/** The stored settings after a save. */
function saved(stored: Record<string, unknown>, result: SettingChanges): unknown {
  if (result.type !== 'ok') throw new Error(JSON.stringify(result));
  const next = structuredClone(stored);
  for (const { path, value } of result.changes as Array<StoredMember>) {
    let node = next as Record<string, unknown>;
    for (const key of path.slice(0, -1)) node = (node[key] ??= {}) as Record<string, unknown>;
    if (value === undefined) delete node[path.at(-1)!];
    else node[path.at(-1)!] = value;
  }
  return next;
}

describe('a form of settings', () => {
  it.each(SETTINGS_GROUPS.map(({ id }) => id))('changes nothing when nothing was edited: %s', (id) => {
    const project = { name: 'Vote', open_for_voters: false, locales: null, default_locale: 'en' };
    expect(changesOf(id, id === 'project' || id === 'languages' ? project : {}, {})).toEqual({
      type: 'ok',
      changes: []
    });
  });

  it('stores only the setting that was changed', () => {
    expect(changesOf('matching', {}, { 'matching.minimumAnswers': 8 })).toEqual({
      type: 'ok',
      changes: [{ path: ['matching', 'minimumAnswers'], value: 8 }]
    });
  });

  it('removes a setting that has its default again, or is emptied', () => {
    const stored = { matching: { minimumAnswers: 8 } };
    const removal = { type: 'ok', changes: [{ path: ['matching', 'minimumAnswers'] }] };
    expect(changesOf('matching', stored, { 'matching.minimumAnswers': 5 })).toEqual(removal);
    expect(changesOf('matching', stored, { 'matching.minimumAnswers': null })).toEqual(removal);
  });

  it('leaves alone what somebody else changed after the form was filled', () => {
    const group = groupOf('project')!;
    const loaded = { name: 'Vote', open_for_voters: false };
    const posted = editedValues(group, loaded, { ...loaded, name: 'Vote 2027' }, OPTIONS.locales);
    expect(settingChanges(group, { ...loaded, open_for_voters: true }, posted, OPTIONS)).toEqual({
      type: 'ok',
      changes: [{ path: ['name'], value: 'Vote 2027' }]
    });
  });

  it('does not check a value that was left as it was stored', () => {
    const stored = { header: { background: 'red', showHelp: false } };
    expect(changesOf('header', stored, { 'header.showHelp': true })).toEqual({
      type: 'ok',
      changes: [{ path: ['header', 'showHelp'] }]
    });
  });

  it.each([
    ['matching', 'matching.minimumAnswers', 0, 'tooSmall'],
    ['matching', 'matching.minimumAnswers', 2.5, 'invalid'],
    ['matching', 'matching.organizationMatching', 'guess', 'unknown'],
    ['header', 'header.background', 'red', 'unknown'],
    ['matching', 'matching.questionWeights', 'triple', 'unknown'],
    ['questions', 'questions.autoAdvance', 'yes', 'invalid'],
    ['questions', 'questions.resultsPreview.electionId', 'election-9', 'unknown'],
    ['contact', 'admin.email', 'nobody', 'invalid'],
    ['privacy', 'privacy.deleteContestantDataOn', '30.6.2027', 'invalid'],
    ['contact', 'mail.senderName', 'a\r\nBcc: x', 'invalid'],
    ['survey', 'survey.linkTemplate', 'javascript:alert(1)', 'invalid'],
    ['results', 'results.sections', [], 'missing'],
    ['results', 'results.sections', ['faction'], 'unknown'],
    ['results', 'results.cardContents.candidate', [{ question: 'question-9' }], 'unknown'],
    ['questions', 'elections.startFromConstituencyGroup', 'group-9', 'unknown'],
    ['access', 'contestantApp.servedEntityTypes', {}, 'missing'],
    ['access', 'contestantApp.servedEntityTypes', { candidate: { registrationModes: ['fax'] } }, 'invalid'],
    ['access', 'access.underMaintenance', 'yes', 'invalid']
  ])('refuses in %s: %s = %j', (id, field, value, code) => {
    expect(changesOf(id, {}, { [field]: value })).toEqual({ type: 'invalid', errors: [{ field, code }] });
  });

  it('writes everything it takes as the stored settings take it', () => {
    const edits: Record<string, SettingValues> = {
      contact: { 'admin.email': 'help@example.org', 'mail.senderName': 'Vote 2027' },
      access: {
        'access.contestantEditing': 'locked',
        'contestantApp.servedEntityTypes': { organization: { registrationModes: ['email'] } }
      },
      questions: {
        'elections.startFromConstituencyGroup': 'group-1',
        'questions.interactiveInfo.enabled': true,
        'questions.autoAdvance': false,
        'questions.resultsPreview.electionId': 'election-1',
        'questions.resultsPreview.contents': [],
        'elections.fewNominationsWarning.thresholds.candidate': 6
      },
      matching: { 'matching.questionWeights': 'normal-double', 'matching.distanceMetric': 'euclidean' },
      pages: { 'frontPage.skipIntro': true, 'video.startMode': 'click' },
      results: {
        'results.sections': ['alliance'],
        'results.cardContents.candidate': [{ question: 'question-1', format: 'tag' }],
        'results.cardContents.alliance': []
      },
      'entity-details': { 'entityDetails.contents.candidate': ['info'] },
      survey: { 'survey.linkTemplate': 'https://example.org/?id={sessionId}', 'survey.showIn': ['navigation'] },
      analytics: { 'analytics.consentMode': 'gated', 'analytics.visitIdMode': 'none' }
    };
    for (const [id, edited] of Object.entries(edits)) {
      const stored = saved({}, changesOf(id, {}, edited));
      expect(StoredSettingsSchema.safeParse(stored), id).toMatchObject({ success: true });
    }
  });

  it('stores an empty list where the default is not empty', () => {
    expect(changesOf('questions', {}, { 'questions.resultsPreview.contents': [] })).toEqual({
      type: 'ok',
      changes: [{ path: ['questions', 'resultsPreview', 'contents'], value: [] }]
    });
  });

  it('knows a stored value that the app drops', () => {
    const field = groupOf('header')!.fields.find((entry) => keyOf(entry) === 'header.background')!;
    expect(isUsable(field, 'base-200')).toBe(true);
    expect(isUsable(field, 'red')).toBe(false);
  });

  describe('of a notice', () => {
    const texts = { 'notifications.voterApp.title': { en: 'Hello' }, 'notifications.voterApp.content': { en: 'Text' } };

    it('stores whether it is shown beside its texts, without which the app takes none of them', () => {
      const stored = saved({}, changesOf('notifications', {}, texts));
      expect(stored).toEqual({
        notifications: { voterApp: { show: false, title: { en: 'Hello' }, content: { en: 'Text' } } }
      });
      expect(StoredSettingsSchema.safeParse(stored).success).toBe(true);
    });

    it('needs its texts in the default language', () => {
      expect(
        changesOf(
          'notifications',
          {},
          { 'notifications.voterApp.show': true, 'notifications.voterApp.title': { fi: 'Hei' } }
        )
      ).toEqual({
        type: 'invalid',
        errors: [
          { field: 'notifications.voterApp.title', code: 'missing' },
          { field: 'notifications.voterApp.content', code: 'missing' }
        ]
      });
    });

    it('leaves nothing stored once it is emptied', () => {
      const stored = {
        notifications: { voterApp: { show: true, title: { en: 'Hello', sv: 'Hej' }, content: { en: 'Text' } } }
      };
      const result = changesOf('notifications', stored, {
        'notifications.voterApp.show': false,
        'notifications.voterApp.title': { en: '' },
        'notifications.voterApp.content': { en: ' ' }
      });
      expect(saved(stored, result)).toEqual({ notifications: { voterApp: {} } });
    });

    it('keeps a text in a language that the project does not offer', () => {
      const stored = {
        notifications: { voterApp: { show: true, title: { en: 'Hello', sv: 'Hej' }, content: { en: 'Text' } } }
      };
      expect(changesOf('notifications', stored, { 'notifications.voterApp.title': { en: 'Hi' } })).toEqual({
        type: 'ok',
        changes: [{ path: ['notifications', 'voterApp', 'title'], value: { en: 'Hi', sv: 'Hej' } }]
      });
    });
  });

  it('leaves alone the other languages of a text', () => {
    const group = groupOf('notifications')!;
    const key = 'notifications.voterApp.title';
    const other = 'notifications.voterApp.content';
    const loaded = { [key]: { en: 'Hello', fi: 'Hei' }, [other]: { en: 'Text' } };
    const posted = editedValues(group, loaded, { ...loaded, [key]: { en: 'Hi', fi: 'Hei' } }, OPTIONS.locales);
    expect(posted).toEqual({ [key]: { en: 'Hi' } });
    const newer = { 'notifications.voterApp.show': true, ...loaded, [key]: { en: 'Hello', fi: 'Moi' } };
    expect(settingChanges(group, newer, posted, OPTIONS)).toEqual({
      type: 'ok',
      changes: [{ path: key.split('.'), value: { en: 'Hi', fi: 'Moi' } }]
    });
  });

  it('posts every language of a text that is cleared', () => {
    const group = groupOf('notifications')!;
    const key = 'notifications.voterApp.title';
    const loaded = { [key]: { en: 'Hello', fi: 'Hei', sv: 'Hej' } };
    expect(editedValues(group, loaded, { [key]: null }, OPTIONS.locales)).toEqual({ [key]: { en: '', fi: '' } });
  });

  it('needs the link of a survey that is shown somewhere', () => {
    const stored = { survey: { linkTemplate: 'https://example.org', showIn: ['navigation'] } };
    expect(changesOf('survey', stored, { 'survey.linkTemplate': null })).toEqual({
      type: 'invalid',
      errors: [{ field: 'survey.linkTemplate', code: 'misfit' }]
    });
  });

  describe('of the languages', () => {
    const project = { locales: ['en', 'fi'], default_locale: 'en' };

    it('stores no list when every language is offered', () => {
      expect(changesOf('languages', project, { locales: ['sv', 'fi', 'en'] })).toEqual({
        type: 'ok',
        changes: [{ path: ['locales'], value: null }]
      });
    });

    it('refuses a default that is not offered', () => {
      expect(changesOf('languages', project, { locales: ['fi'] })).toEqual({
        type: 'invalid',
        errors: [{ field: 'default_locale', code: 'misfit' }]
      });
    });
  });
});

describe('isUsable', () => {
  const field = groupOf('matching')!.fields.find((entry) => keyOf(entry) === 'matching.organizationMatching')!;

  it('tells a stored value the app does not take, whose default is then shown', () => {
    expect([undefined, 'none', 'guess'].map((value) => isUsable(field, value))).toEqual([true, true, false]);
    const group = groupOf('matching')!;
    expect(initialValues(group, { 'matching.organizationMatching': 'guess' }, POOL)).toMatchObject({
      'matching.organizationMatching': defaultOf(field)
    });
  });

  it('does not count a sibling that is missing against a value', () => {
    const title = groupOf('notifications')!.fields.find((entry) => keyOf(entry) === 'notifications.voterApp.title')!;
    expect(isUsable(title, { en: 'Hello' })).toBe(true);
  });
});
