import { describe, expect, test } from 'vitest';
import { FEATURE_KEYWORD_PATTERN, FEATURE_KEYWORDS, FeatureListSchema } from './features';

describe('the feature keywords', () => {
  test('the codebase gates exactly the llm feature', () => {
    expect(FEATURE_KEYWORDS).toEqual(['llm']);
  });

  test.each(['llm', 'a', 'a_b-1', 'a'.repeat(32)])('the pattern accepts %j', (keyword) => {
    expect(FEATURE_KEYWORD_PATTERN.test(keyword)).toBe(true);
  });

  test.each(['', 'LLM', '1a', '_a', ' llm', 'llm ', 'l.m', 'a'.repeat(33)])('the pattern refuses %j', (keyword) => {
    expect(FEATURE_KEYWORD_PATTERN.test(keyword)).toBe(false);
  });
});

describe('FeatureListSchema', () => {
  test.each([[[]], [['llm']], [['llm', 'x-y']]])('accepts %j', (list) => {
    expect(FeatureListSchema.safeParse(list)).toEqual({ success: true, data: list });
  });

  test.each([[['llm', 'llm']], [['LLM']], [[null]], ['llm']])('refuses %j', (list) => {
    expect(FeatureListSchema.safeParse(list).success).toBe(false);
  });
});
