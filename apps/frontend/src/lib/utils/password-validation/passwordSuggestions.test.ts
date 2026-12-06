import { describe, expect, test } from 'vitest';
import { PUBLIC_DESCRIBED_SHAPES, RECORDED_SHAPES, SITTING, witnessOf } from './passwordSuggestionShapes';
import { validatePasswordDetails } from './passwordValidation';
import type { CharacterShape, Sitting, SuggestionShape } from './passwordSuggestionShapes';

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

/**
 * The enforced rules a password fails with `LONG_ADDRESS` as the username, sorted.
 */
function failingEnforcedRules(password: string): Array<string> {
  return Object.entries(validatePasswordDetails(password, LONG_ADDRESS).details)
    .filter(([, rule]) => (!rule.negative || rule.enforced) && !rule.status)
    .map(([name]) => name)
    .sort();
}

/** The browsers every sitting must try, matched against the start of an outcome's `source`. */
const REQUIRED_BROWSERS: ReadonlyArray<string> = ['Chrome', 'Firefox', 'Safari'];
const SURFACES: ReadonlyArray<SuggestionShape['surface']> = ['set-password', 'reset'];
const FINDING_ID = /^F-\d{2}$/;

/**
 * Everything that keeps a sitting record from being complete: a required browser or a password manager without an outcome on a surface, a passing outcome without exactly one recorded shape, a recorded shape without a passing outcome, a finding id not of the form `F-nn`, or a shape recorded on another date.
 */
function sittingProblems(sitting: Sitting, shapes: ReadonlyArray<SuggestionShape>): Array<string> {
  const problems: Array<string> = [];
  for (const surface of SURFACES) {
    for (const browser of REQUIRED_BROWSERS) {
      if (!sitting.outcomes.some((o) => o.kind === 'browser' && o.source.startsWith(browser) && o.surface === surface))
        problems.push(`${browser} has no outcome on ${surface}`);
    }
  }
  const managers = new Set(sitting.outcomes.filter((o) => o.kind === 'manager').map((o) => o.source));
  if (managers.size === 0) problems.push('no password manager has an outcome');
  for (const manager of managers) {
    for (const surface of SURFACES) {
      if (!sitting.outcomes.some((o) => o.source === manager && o.surface === surface))
        problems.push(`${manager} has no outcome on ${surface}`);
    }
  }
  for (const o of sitting.outcomes) {
    if (o.outcome === 'passes') {
      const rows = shapes.filter((shape) => shape.source === o.source && shape.surface === o.surface).length;
      if (rows !== 1) problems.push(`${o.source} passes on ${o.surface} with ${rows} recorded shapes`);
    } else if (!FINDING_ID.test(o.outcome.finding)) {
      problems.push(`${o.source} on ${o.surface} names ${o.outcome.finding}, not a finding id`);
    }
  }
  for (const shape of shapes) {
    if (
      !sitting.outcomes.some((o) => o.source === shape.source && o.surface === shape.surface && o.outcome === 'passes')
    )
      problems.push(`${shape.source} on ${shape.surface} is recorded without a passing outcome`);
    if (shape.recordedOn !== sitting.date)
      problems.push(`${shape.source} on ${shape.surface} is recorded on ${shape.recordedOn}, not ${sitting.date}`);
  }
  return problems;
}

/** A synthetic complete sitting, for proving the guard. */
function completeSitting(): Sitting {
  return {
    date: '2027-01-01',
    outcomes: [
      ...SURFACES.map((surface) => ({
        source: 'Chrome 131 (macOS 15)',
        kind: 'browser' as const,
        surface,
        outcome: { finding: 'F-01' }
      })),
      ...SURFACES.map((surface) => ({
        source: 'Firefox 133 (macOS 15)',
        kind: 'browser' as const,
        surface,
        outcome: 'passes' as const
      })),
      ...SURFACES.map((surface) => ({
        source: 'Safari 18 (macOS 15)',
        kind: 'browser' as const,
        surface,
        outcome: 'passes' as const
      })),
      ...SURFACES.map((surface) => ({
        source: '1Password 8 (macOS 15)',
        kind: 'manager' as const,
        surface,
        outcome: { finding: 'F-02' }
      }))
    ]
  };
}

/** The recorded shapes that go with `completeSitting`. */
function completeShapes(): Array<SuggestionShape> {
  return completeSitting()
    .outcomes.filter((o) => o.outcome === 'passes')
    .map((o) => ({
      source: o.source,
      surface: o.surface,
      length: 20,
      classes: { lower: true, upper: true, digit: true, symbol: true },
      symbols: '-',
      recordedOn: '2027-01-01'
    }));
}

describe('no character class is required', () => {
  test.each(GRID.filter((shape) => shape.length >= 8).map((shape) => ({ name: describeShape(shape), shape })))(
    '$name passes',
    ({ shape }) => {
      expect(failingEnforcedRules(witnessOf(shape))).toEqual([]);
    }
  );
});

describe('verdicts on the publicly described shapes', () => {
  test.each(PUBLIC_DESCRIBED_SHAPES)('$source, $length characters', (shape) => {
    const validation = validatePasswordDetails(witnessOf(shape), LONG_ADDRESS);
    expect(validation.status).toBe(shape.expectedToday);
    expect(failingEnforcedRules(witnessOf(shape))).toEqual([...shape.failingRules].sort());
  });
});

describe('every recorded browser suggestion passes the rule list', () => {
  test('every recorded shape has a witness', () => {
    for (const shape of RECORDED_SHAPES) expect(() => witnessOf(shape), shape.source).not.toThrow();
  });

  test.each(RECORDED_SHAPES)('$source on $surface', (shape) => {
    expect(validatePasswordDetails(witnessOf(shape), LONG_ADDRESS).status).toBe(true);
  });
});

describe('the sitting record is complete', () => {
  test('nothing is recorded without a sitting, and a recorded sitting is complete', () => {
    if (SITTING === null) {
      expect(RECORDED_SHAPES).toEqual([]);
    } else {
      expect(sittingProblems(SITTING, RECORDED_SHAPES)).toEqual([]);
    }
  });

  test('a complete sitting has no problems', () => {
    expect(sittingProblems(completeSitting(), completeShapes())).toEqual([]);
  });

  test('a browser missing an outcome on a surface is a problem', () => {
    const sitting = completeSitting();
    const outcomes = sitting.outcomes.filter((o) => !(o.source.startsWith('Safari') && o.surface === 'reset'));
    expect(sittingProblems({ ...sitting, outcomes }, completeShapes()).length).toBeGreaterThan(0);
  });

  test('a sitting with no password manager is a problem', () => {
    const sitting = completeSitting();
    const outcomes = sitting.outcomes.filter((o) => o.kind !== 'manager');
    expect(sittingProblems({ ...sitting, outcomes }, completeShapes()).length).toBeGreaterThan(0);
  });

  test('a passing outcome without its shape, or a shape without a passing outcome, is a problem', () => {
    const shapes = completeShapes();
    expect(sittingProblems(completeSitting(), shapes.slice(1)).length).toBeGreaterThan(0);
    expect(
      sittingProblems(completeSitting(), [...shapes, { ...shapes[0], source: 'Edge 131 (Windows 11)' }]).length
    ).toBeGreaterThan(0);
    expect(sittingProblems(completeSitting(), [...shapes, shapes[0]]).length).toBeGreaterThan(0);
  });

  test('a finding id not of the form F-nn is a problem', () => {
    const sitting = completeSitting();
    const outcomes = sitting.outcomes.map((o) =>
      o.outcome === 'passes' ? o : { ...o, outcome: { finding: 'chrome fails' } }
    );
    expect(sittingProblems({ ...sitting, outcomes }, completeShapes()).length).toBeGreaterThan(0);
  });

  test('a shape recorded on another date than the sitting is a problem', () => {
    const shapes = completeShapes().map((shape, i) => (i === 0 ? { ...shape, recordedOn: '2027-01-02' } : shape));
    expect(sittingProblems(completeSitting(), shapes).length).toBeGreaterThan(0);
  });
});
