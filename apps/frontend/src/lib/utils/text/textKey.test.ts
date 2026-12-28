import { describe, expect, it } from 'vitest';
import { textKey } from './textKey';

describe('textKey', () => {
  it('makes notations of a text equal', () => {
    expect(new Set(['Äijälä, Anna-Liisa', 'ÄIJÄLÄ  ANNA LIISA', 'Äijälä Anna–Liisa'].map(textKey))).toEqual(
      new Set(['aijala anna liisa'])
    );
    expect(textKey("Søren O'Brien")).toBe('soren obrien');
  });
});
