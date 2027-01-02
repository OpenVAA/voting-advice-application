import { describe, expect, it } from 'vitest';
import { settingEffects, settingWarnings } from './settingsAdvice';
import { APP_SETTING_FIELDS, defaultOf, groupOf, keyOf } from './settingsFields';
import type { SettingsFacts } from './settingsAdvice';
import type { SettingValues } from './settingsForm';

const DEFAULTS: SettingValues = {
  ...Object.fromEntries(APP_SETTING_FIELDS.map((field) => [keyOf(field), defaultOf(field) ?? null])),
  'contestantApp.servedEntityTypes': { candidate: { registrationModes: ['email'] } }
};

const FACTS: SettingsFacts = {
  opinionQuestions: 10,
  nominated: { candidate: true, organization: true, alliance: false },
  nominable: ['candidate', 'organization'],
  constituencyGroups: { 'group-1': null },
  elections: { 'election-1': null },
  questions: { 'question-1': null }
};

function warned(values: SettingValues, facts: Partial<SettingsFacts> = {}): Array<string> {
  return settingWarnings({ ...DEFAULTS, ...values }, { ...FACTS, ...facts }).map(
    ({ field, message }) => `${field}: ${message.split('.').at(-1)}`
  );
}

describe('settingWarnings', () => {
  it('says nothing of settings that fit', () => {
    expect(warned({})).toEqual([]);
  });

  it.each<[SettingValues, Partial<SettingsFacts>, string]>([
    [{ 'questions.resultsPreview.electionId': 'election-9' }, {}, 'questions.resultsPreview.electionId: election'],
    [
      {
        'elections.fewNominationsWarning.thresholds.candidate': 6,
        'elections.fewNominationsWarning.showIn': []
      },
      {},
      'elections.fewNominationsWarning.showIn: fewNowhere'
    ],
    [{}, { opinionQuestions: 4 }, 'matching.minimumAnswers: minimumAnswers'],
    [{ 'results.sections': ['alliance'] }, {}, 'results.sections: noAlliances'],
    [{ 'results.cardContents.candidate': [{ question: 'gone' }] }, {}, 'results.cardContents.candidate: cardQuestion'],
    [{ 'elections.startFromConstituencyGroup': 'gone' }, {}, 'elections.startFromConstituencyGroup: constituencyGroup'],
    [
      { 'contestantApp.servedEntityTypes': { candidate: { registrationModes: [] } } },
      {},
      'contestantApp.servedEntityTypes: noRegistration'
    ],
    [{}, { nominable: ['organization'] }, 'contestantApp.servedEntityTypes: servedCandidates'],
    [
      { 'contestantApp.servedEntityTypes': { organization: { registrationModes: ['email'] } } },
      { nominable: ['candidate'] },
      'contestantApp.servedEntityTypes: servedOrganizations'
    ],
    [{ 'survey.linkTemplate': 'https://example.org' }, {}, 'survey.showIn: surveyNowhere'],
    [
      { 'survey.showIn': ['resultsPopup'], 'results.showSurveyPopup': 0 },
      {},
      'results.showSurveyPopup: surveyPopupOff'
    ],
    [{ 'analytics.enabled': false, 'analytics.trackEvents': true }, {}, 'analytics.trackEvents: trackingOff']
  ])('names the field that fixes %j', (values, facts, expected) => {
    expect(warned(values, facts)).toEqual([expected]);
  });

  it('allows a closed Contestant App with no way to register, whoever is nominated', () => {
    expect(
      warned(
        {
          'access.contestantApp': false,
          'contestantApp.servedEntityTypes': { candidate: { registrationModes: [] } }
        },
        { nominable: ['organization'] }
      )
    ).toEqual([]);
  });
});

describe('settingEffects', () => {
  function effects(id: string, before: SettingValues, after: SettingValues): Array<string> {
    return settingEffects(groupOf(id)!, before, after).map(({ message, locale }) =>
      [message.split('.').at(-1), locale].filter(Boolean).join(' ')
    );
  }

  it('says what opening and closing to voters does', () => {
    expect(effects('project', { open_for_voters: false }, { open_for_voters: true })).toEqual(['open']);
    expect(effects('project', { open_for_voters: true }, { open_for_voters: false })).toEqual(['close']);
    expect(effects('project', { open_for_voters: true }, { open_for_voters: true })).toEqual([]);
  });

  it.each([
    ['suspension', 'openSuspended'],
    ['time', 'openTimeOver']
  ] as const)('says that a project closed by its %s stays closed when it is opened', (closedBy, message) => {
    const group = groupOf('project')!;
    const closed = { open_for_voters: false };
    const open = { open_for_voters: true };
    expect(settingEffects(group, closed, open, closedBy)).toEqual([
      { message: `adminApp.settings.effects.${message}` }
    ]);
    expect(settingEffects(group, open, closed, closedBy)).toEqual([{ message: 'adminApp.settings.effects.close' }]);
  });

  it('says what each change of the languages does', () => {
    expect(
      effects(
        'languages',
        { locales: ['en', 'fi'], default_locale: 'en' },
        { locales: ['fi', 'sv'], default_locale: 'fi' }
      )
    ).toEqual(['localeRemoved en', 'localeAdded sv', 'defaultLocale fi']);
  });

  it('says what stops working when access is narrowed, and nothing when it is widened', () => {
    const wide = {
      'access.underMaintenance': false,
      'access.contestantApp': true,
      'access.contestantEditing': 'open',
      'contestantApp.servedEntityTypes': { candidate: { registrationModes: ['email', 'code'] } }
    };
    const narrow = {
      'access.underMaintenance': true,
      'access.contestantApp': false,
      'access.contestantEditing': 'locked',
      'contestantApp.servedEntityTypes': { candidate: { registrationModes: ['email'] } }
    };
    expect(effects('access', wide, narrow)).toEqual(['maintenance', 'contestantAppOff', 'locked', 'registration']);
    expect(effects('access', narrow, wide)).toEqual([]);
  });

  it('says what a day for deleting contestant data does when it is set or moved, and that a day reached deletes at once', () => {
    const key = 'privacy.deleteContestantDataOn';
    const group = groupOf('privacy')!;
    function said(before: string | null, after: string | null): Array<string> {
      return settingEffects(group, { [key]: before }, { [key]: after }, undefined, '2027-06-30').map(({ message }) =>
        message.split('.').at(-1)!
      );
    }
    expect(said(null, '2027-07-01')).toEqual(['deleteContestantData']);
    expect(said('2027-07-01', '2027-08-01')).toEqual(['deleteContestantData']);
    expect(said(null, '2027-06-30')).toEqual(['deleteContestantData', 'deleteContestantDataNow']);
    expect(said('2027-07-01', '2027-01-01')).toEqual(['deleteContestantData', 'deleteContestantDataNow']);
    expect(said('2027-07-01', '2027-07-01')).toEqual([]);
    expect(said('2027-07-01', null)).toEqual([]);
    expect(said('2027-07-01', '')).toEqual([]);
  });

  it('says what counting without consent does, only when it begins', () => {
    const key = 'analytics.consentMode';
    expect(effects('analytics', { [key]: null }, { [key]: 'free' })).toEqual(['consentFree']);
    expect(effects('analytics', { [key]: 'free' }, { [key]: 'free' })).toEqual([]);
    expect(effects('analytics', { [key]: 'free' }, { [key]: 'gated' })).toEqual([]);
  });
});
