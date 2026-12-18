/**
 * Unit tests for the locale URL prefix.
 *
 * Run: yarn vitest run --config tests/vitest.config.ts localePath
 */
import { describe, expect, it } from 'vitest';
import { localePath } from './localePath';

describe('localePath', () => {
  it('gives the base locale no prefix', () => {
    expect(localePath('en')).toBe('');
  });

  it.each([
    ['fi', '/fi'],
    ['sv', '/sv']
  ])('gives %s the prefix %s', (locale, prefix) => {
    expect(localePath(locale)).toBe(prefix);
  });
});
