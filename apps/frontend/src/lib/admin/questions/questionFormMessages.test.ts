import { describe, expect, it } from 'vitest';
import { questionFormErrorMessage } from './questionFormMessages';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const NAMES = { en: 'English', fi: 'Suomi' };
const E = 'adminApp.questions.editor.errors';

describe('questionFormErrorMessage', () => {
  it('names the message after the code', () => {
    expect(questionFormErrorMessage({ field: 'settings:min', code: 'notNumber' }, t, NAMES)).toBe(`${E}.notNumber`);
  });

  it('passes the parameters on', () => {
    expect(questionFormErrorMessage({ field: 'settings:max', code: 'atMost', params: { max: 4 } }, t, NAMES)).toBe(
      `${E}.atMost{"max":4}`
    );
  });

  it('shows a language by its name', () => {
    expect(
      questionFormErrorMessage(
        { field: 'choice:c0:label', code: 'choiceLabelMissing', params: { position: 1, language: 'fi' } },
        t,
        NAMES
      )
    ).toBe(`${E}.choiceLabelMissing{"position":1,"language":"Suomi"}`);
  });

  it('keeps a language code that has no name', () => {
    expect(questionFormErrorMessage({ field: 'name', code: 'nameMissing', params: { language: 'sv' } }, t, NAMES)).toBe(
      `${E}.nameMissing{"language":"sv"}`
    );
  });
});
