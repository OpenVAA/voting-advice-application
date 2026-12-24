import { describe, expect, it } from 'vitest';
import { stripQueryAndFragment } from './stripQueryAndFragment';

describe('stripQueryAndFragment', () => {
  it.each<[string, string]>([
    ['https://x/v.webm?token=a#t=1', 'https://x/v.webm'],
    ['https://x/v.webm#t=1', 'https://x/v.webm'],
    ['https://x/v.webm', 'https://x/v.webm']
  ])('%s → %s', (url, expected) => {
    expect(stripQueryAndFragment(url)).toBe(expected);
  });
});
