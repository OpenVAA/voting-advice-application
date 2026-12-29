/**
 * The message key of each way a question write can be refused: one key per refusal, chosen by the refusal type alone, and every key present in the English catalogue.
 */

import { describe, expect, it } from 'vitest';
import { questionRefusalKey } from './questionRefusals';
import catalogue from '../../../../messages/en/adminApp.questions.json';
import type { QuestionRefusal } from './questionRefusals';

const EXPECTED: Record<QuestionRefusal, string> = {
  answersInvalidated: 'adminApp.questions.editor.refused.answers',
  invalid: 'adminApp.questions.editor.refused.invalid',
  forbidden: 'adminApp.questions.editor.refused.forbidden',
  'not-found': 'adminApp.questions.editor.refused.deleted',
  failure: 'adminApp.questions.errors.writeFailed',
  sharedChanged: 'adminApp.questions.editor.refused.sharedChanged'
};

/**
 * The message a dotted key names in the catalogue, or undefined.
 * @param key - A key under `adminApp.questions`.
 * @returns The message.
 */
function messageOf(key: string): unknown {
  const path = key.slice('adminApp.questions.'.length).split('.');
  let node: unknown = catalogue['adminApp.questions'];
  for (const segment of path) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[segment];
  }
  return node;
}

describe('questionRefusalKey', () => {
  it.each(Object.entries(EXPECTED))('maps %s to %s', (refusal, key) => {
    expect(questionRefusalKey(refusal as QuestionRefusal)).toBe(key);
  });

  it('answers only keys the English catalogue holds', () => {
    for (const refusal of Object.keys(EXPECTED) as Array<QuestionRefusal>) {
      expect(typeof messageOf(questionRefusalKey(refusal))).toBe('string');
    }
  });

  it('takes the refusal type alone, never an error or its text', () => {
    // @ts-expect-error -- an error object is not a refusal
    expect(() => questionRefusalKey({ code: 'OV012', message: 'entity 3333' })).toThrow();
    // @ts-expect-error -- a successful outcome is not a refusal
    expect(() => questionRefusalKey('saved')).toThrow();
  });
});
