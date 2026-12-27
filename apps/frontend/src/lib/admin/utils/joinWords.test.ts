import { describe, expect, it } from 'vitest';
import { joinWords } from './joinWords';

describe('joinWords', () => {
  it("joins with the language's own word for and", () => {
    expect(joinWords(['a', 'b', 'c'], 'en')).toBe('a, b, and c');
    expect(joinWords(['a', 'b'], 'fi')).toBe('a ja b');
    expect(joinWords(['a'], 'en')).toBe('a');
  });
});
