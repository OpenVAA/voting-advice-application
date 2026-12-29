import { describe, expect, it } from 'vitest';
import { isOutsideLimits, readAnswer } from './readAnswer';

const CHOICES = ['1', '2', '3'];

describe('readAnswer', () => {
  it.each([
    ['text', 'Plain', 'Plain'],
    ['text', '{"en":"Yes","fi":"Kyllä"}', { en: 'Yes', fi: 'Kyllä' }],
    ['text', '{not json', '{not json'],
    ['text', 7, undefined],
    ['number', ' 7.5 ', 7.5],
    ['number', 0, 0],
    ['number', 'seven', undefined],
    ['number', '', undefined],
    ['boolean', 'TRUE', true],
    ['boolean', false, false],
    ['boolean', 'yes', undefined],
    ['date', '2027-04-18', '2027-04-18'],
    ['date', '18.4.2027', undefined],
    ['singleChoiceOrdinal', 2, '2'],
    ['singleChoiceCategorical', ' 3 ', '3'],
    ['singleChoiceOrdinal', '4', undefined],
    ['multipleText', '["a","b"]', ['a', 'b']],
    ['multipleText', 'a, b', undefined],
    ['image', { path: 'x.png' }, undefined]
  ])('reads %s %o as %o', (type, value, expected) => {
    expect(readAnswer({ type, choices: CHOICES, draft: false }, value)).toEqual(expected);
  });

  it.each([
    ['["1","2"]', ['1', '2']],
    [[1], ['1']],
    ['["1","1"]', undefined],
    ['["1","9"]', undefined],
    ['["1","2","3"]', undefined],
    ['[]', undefined],
    ['1', ['1']],
    ['2, 1', ['2', '1']],
    ['1, 9', undefined],
    ['', undefined]
  ])('reads %o as one or two different choices', (value, expected) => {
    const question = { type: 'multipleChoiceCategorical', choices: CHOICES, draft: false, min: 1, max: 2 };
    expect(readAnswer(question, value)).toEqual(expected);
  });
});

describe('isOutsideLimits', () => {
  it.each([
    ['number', 5, false],
    ['number', 6, true],
    ['number', 0, true],
    ['text', 'abcde', false],
    ['text', 'abcd🎃', false],
    ['text', 'abcdef', true],
    ['text', { en: 'a', fi: 'abcdef' }, true],
    ['multipleText', ['a', 'b', 'c', 'd', 'e'], false],
    ['multipleText', ['a', 'b', 'c', 'd', 'e', 'f'], true]
  ])('judges %s %o as %o', (type, value, expected) => {
    const min = type === 'number' ? { min: 1 } : {};
    expect(isOutsideLimits({ type, choices: [], draft: false, max: 5, ...min }, value)).toBe(expected);
  });

  it('accepts any answer to a question without limits', () => {
    expect(isOutsideLimits({ type: 'number', choices: [], draft: false }, -1e9)).toBe(false);
    expect(isOutsideLimits({ type: 'text', choices: [], draft: false }, 'a'.repeat(1000))).toBe(false);
  });
});
