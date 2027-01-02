import { describe, expect, it } from 'vitest';
import { isFeatureAllowed, withheldFeatures } from './plans';

describe('isFeatureAllowed', () => {
  it('allows every feature where none are named', () => {
    expect(isFeatureAllowed(null, 'llm')).toBe(true);
    expect(isFeatureAllowed(['branding'], 'llm')).toBe(false);
    expect(isFeatureAllowed(['llm'], 'llm')).toBe(true);
  });
});

describe('withheldFeatures', () => {
  it('names every feature that is not allowed, and none where every one is', () => {
    expect(withheldFeatures(['llm', 'branding', 'later_feature'])).toEqual([
      'hide_credit',
      'identity_provider',
      'previews',
      'connected_programs'
    ]);
    expect(withheldFeatures(null)).toEqual([]);
  });
});
