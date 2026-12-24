import { describe, expect, it } from 'vitest';
import { readTestConditionParam, TEST_CONDITION_NAME_PATTERN, testConditionVariant } from './testConditions';
import type { TestConditions } from './testConditions';

describe('TEST_CONDITION_NAME_PATTERN', () => {
  it.each([
    ['x', true],
    ['A-b_9', true],
    ['x'.repeat(64), true],
    ['x'.repeat(65), false],
    ['', false],
    ['a b', false],
    ['a@b', false]
  ])('%j matches: %s', (name, expected) => {
    expect(TEST_CONDITION_NAME_PATTERN.test(name)).toBe(expected);
  });
});

describe('readTestConditionParam', () => {
  const conditions: TestConditions = { B: {}, C: {} };

  it.each([
    ['testCondition=B', conditions, 'B'],
    ['testCondition=B&testCondition=C', conditions, 'B'],
    ['testCondition=D', conditions, undefined],
    ['testCondition=', conditions, undefined],
    ['', conditions, undefined],
    ['other=B', conditions, undefined],
    ['testCondition=B', undefined, undefined],
    ['testCondition=__proto__', conditions, undefined],
    ['testCondition=constructor', conditions, undefined],
    ['testCondition=toString', conditions, undefined],
    ['testCondition=hasOwnProperty', conditions, undefined]
  ])('?%s gives %j', (search, map, expected) => {
    expect(readTestConditionParam({ searchParams: new URLSearchParams(search), conditions: map })).toBe(expected);
  });

  it('refuses a key that does not match the name pattern', () => {
    expect(
      readTestConditionParam({ searchParams: new URLSearchParams('testCondition=a+b'), conditions: { 'a b': {} } })
    ).toBeUndefined();
  });
});

describe('testConditionVariant', () => {
  const variant = { matching: { minimumAnswers: 2 } };
  const conditions: TestConditions = { B: variant };

  it('returns the named variant', () => {
    expect(testConditionVariant({ conditions, name: 'B' })).toBe(variant);
  });

  it.each([['C'], ['__proto__'], ['constructor'], ['toString'], [undefined]])('gives undefined for %j', (name) => {
    expect(testConditionVariant({ conditions, name })).toBeUndefined();
  });

  it('gives undefined without conditions', () => {
    expect(testConditionVariant({ conditions: undefined, name: 'B' })).toBeUndefined();
  });
});
