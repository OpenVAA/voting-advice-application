import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { chosenSelection, selectionOf, settingsOf, stepOf } from './readFacts';

const appSettings = { ...staticSettings, ...dynamicSettings } as AppSettings;

/** A project with the given elections, all held in the same two constituencies. */
function dataRootOf(electionIds: Array<string>, constituencyIds = ['north', 'south']): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData(electionIds.map((id) => ({ id, name: id, constituencyGroupIds: ['regions'] })));
  dataRoot.provideConstituencyData({
    groups: [{ id: 'regions', name: 'Regions', constituencyIds }],
    constituencies: constituencyIds.map((id) => ({ id, name: id }))
  });
  return dataRoot;
}

describe('the settings the controller reads', () => {
  it('are read from the project settings', () => {
    const settings = settingsOf({
      ...appSettings,
      projectClosed: true,
      frontPage: { ...appSettings.frontPage, skipIntro: true },
      answerSaving: { ...appSettings.answerSaving, prompt: 'beforeQuestions' },
      questions: {
        ...appSettings.questions,
        questionsIntro: { ...appSettings.questions.questionsIntro, show: false },
        categoryIntros: { show: true, allowSkip: true }
      },
      matching: { ...appSettings.matching, minimumAnswers: 7 },
      entities: { ...appSettings.entities, showAllNominations: false }
    });
    expect(settings).toMatchObject({
      closed: true,
      skipIntro: true,
      asksSavingBeforeQuestions: true,
      showQuestionsIntro: false,
      showCategoryIntros: true,
      allowCategorySkip: true,
      minimumAnswers: 7,
      showAllNominations: false
    });
  });

  it('do not ask before the questions when the project asks in a popup', () => {
    expect(
      settingsOf({ ...appSettings, answerSaving: { ...appSettings.answerSaving, prompt: 'popup' } })
        .asksSavingBeforeQuestions
    ).toBe(false);
  });
});

describe('the selection an address comes to', () => {
  it('is chosen where the address names it', () => {
    expect(
      selectionOf({ appSettings, dataRoot: dataRootOf(['a', 'b']), electionId: ['a'], constituencyId: ['north'] })
    ).toEqual({
      first: 'elections',
      elections: 'chosen',
      constituencies: 'chosen',
      electionId: ['a'],
      constituencyId: ['north']
    });
  });

  it('is implied where there is one choice, and needed where there are more', () => {
    expect(selectionOf({ appSettings, dataRoot: dataRootOf(['a']) })).toMatchObject({
      elections: 'implied',
      constituencies: 'needed',
      electionId: ['a']
    });
    expect(selectionOf({ appSettings, dataRoot: dataRootOf(['a'], ['only']) })).toMatchObject({
      elections: 'implied',
      constituencies: 'implied',
      electionId: ['a'],
      constituencyId: ['only']
    });
    const open = selectionOf({ appSettings, dataRoot: dataRootOf(['a', 'b']) });
    expect(open).toMatchObject({ elections: 'needed', constituencies: 'needed' });
    expect(open.electionId).toBeUndefined();
    expect(open.constituencyId).toBeUndefined();
  });

  it('reads an empty list of ids as none', () => {
    expect(
      selectionOf({ appSettings, dataRoot: dataRootOf(['a', 'b']), electionId: [], constituencyId: [] })
    ).toMatchObject({ elections: 'needed', constituencies: 'needed' });
  });

  it('starts from the constituencies when the project names a group to start from', () => {
    const settings = { ...appSettings, elections: { ...appSettings.elections, startFromConstituencyGroup: 'regions' } };
    expect(selectionOf({ appSettings: settings, dataRoot: dataRootOf(['a', 'b']) }).first).toBe('constituencies');
  });

  it('needs no data when the address names it in full', () => {
    expect(chosenSelection(['a'], ['north'])).toEqual({
      first: 'elections',
      elections: 'chosen',
      constituencies: 'chosen',
      electionId: ['a'],
      constituencyId: ['north']
    });
  });
});

describe('what the address of a step does', () => {
  it('follows the outcome the order of the selection decided', () => {
    expect(stepOf({ action: 'show' })).toBe('show');
    expect(stepOf({ action: 'done' })).toBe('done');
    expect(stepOf({ action: 'goto', step: 'constituencies' })).toBe('other');
  });
});
