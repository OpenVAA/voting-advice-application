import { describe, expect, test } from 'vitest';
import { witnessOf } from './passwordSuggestionShapes';
import type { CharacterShape } from './passwordSuggestionShapes';

/** The account address the set-password form passes as the username. */
const LONG_ADDRESS = 'candidate.with.a.long.address@example.org';

type CharacterClass = keyof CharacterShape['classes'];

const CLASS_NAMES: ReadonlyArray<CharacterClass> = ['lower', 'upper', 'digit', 'symbol'];

/**
 * The character classes as the rule list defines them.
 */
const IS_IN_CLASS: Record<CharacterClass, (character: string) => boolean> = {
  lower: (character) => isLetter(character) && character === character.toLowerCase(),
  upper: (character) => isLetter(character) && character === character.toUpperCase(),
  digit: (character) => /[0-9]/.test(character),
  symbol: (character) => !isLetter(character) && !/[0-9]/.test(character)
};

function isLetter(character: string): boolean {
  return character.toLowerCase() !== character.toUpperCase();
}

/**
 * Every non-empty subset of the four classes.
 */
function classSubsets(): Array<CharacterShape['classes']> {
  const subsets: Array<CharacterShape['classes']> = [];
  for (let mask = 1; mask < 1 << CLASS_NAMES.length; mask++) {
    subsets.push({
      lower: (mask & 1) !== 0,
      upper: (mask & 2) !== 0,
      digit: (mask & 4) !== 0,
      symbol: (mask & 8) !== 0
    });
  }
  return subsets;
}

function classCount(classes: CharacterShape['classes']): number {
  return CLASS_NAMES.filter((name) => classes[name]).length;
}

function hasRunOfFour(text: string): boolean {
  return /(.)\1\1\1/su.test(text);
}

/**
 * Whether the text contains any two consecutive characters of the address, case-insensitively.
 */
function containsPartOfAddress(text: string): boolean {
  const lowered = text.toLowerCase();
  for (let i = 0; i < LONG_ADDRESS.length - 1; i++) {
    if (lowered.includes(LONG_ADDRESS.slice(i, i + 2).toLowerCase())) return true;
  }
  return false;
}

const GRID: Array<CharacterShape> = [8, 12, 15, 20, 64].flatMap((length) =>
  classSubsets()
    .filter((classes) => classCount(classes) <= length)
    .flatMap((classes): Array<CharacterShape> => {
      if (!classes.symbol) return [{ length, classes }];
      // One symbol character alone cannot fill a symbol-only witness without a run, so that subset is given two.
      const onlySymbols = classCount(classes) === 1;
      return [
        onlySymbols ? { length, classes, symbols: '-_' } : { length, classes },
        { length, classes, symbols: '_.~' }
      ];
    })
);

function describeShape(shape: CharacterShape): string {
  const present = CLASS_NAMES.filter((name) => shape.classes[name]).join('+');
  return `${shape.length} × ${present}${shape.symbols ? ` (${shape.symbols})` : ''}`;
}

describe('the witness is faithful to its shape', () => {
  test.each(GRID.map((shape) => ({ name: describeShape(shape), shape })))('$name', ({ shape }) => {
    const witness = witnessOf(shape);
    expect(witness).toHaveLength(shape.length);
    const characters = witness.split('');
    for (const name of CLASS_NAMES) {
      expect(characters.some(IS_IN_CLASS[name]), `class ${name}`).toBe(shape.classes[name]);
    }
    expect(hasRunOfFour(witness)).toBe(false);
    expect(witness).not.toContain('@');
    expect(containsPartOfAddress(witness)).toBe(false);
    const symbols = shape.symbols ?? '-';
    for (const character of characters.filter(IS_IN_CLASS.symbol)) {
      expect(symbols).toContain(character);
    }
  });

  test('the grid covers every length and class subset', () => {
    expect(GRID.length).toBeGreaterThanOrEqual(5 * 15);
  });

  test('the witness is deterministic', () => {
    for (const shape of GRID) {
      expect(witnessOf(shape)).toBe(witnessOf({ ...shape, classes: { ...shape.classes } }));
    }
  });

  test('a shape with no character class is refused', () => {
    expect(() =>
      witnessOf({ length: 12, classes: { lower: false, upper: false, digit: false, symbol: false } })
    ).toThrow();
  });

  test('a shape shorter than its number of classes is refused', () => {
    expect(() => witnessOf({ length: 3, classes: { lower: true, upper: true, digit: true, symbol: true } })).toThrow();
  });

  test('symbols that are letters or digits, or given without the symbol class, are refused', () => {
    expect(() =>
      witnessOf({ length: 12, classes: { lower: true, upper: true, digit: true, symbol: true }, symbols: '-a' })
    ).toThrow();
    expect(() =>
      witnessOf({ length: 12, classes: { lower: true, upper: true, digit: true, symbol: false }, symbols: '-' })
    ).toThrow();
  });

  test('a symbol-only shape with a single symbol character is refused, since its witness would be one run', () => {
    expect(() =>
      witnessOf({ length: 8, classes: { lower: false, upper: false, digit: false, symbol: true } })
    ).toThrow();
  });
});
