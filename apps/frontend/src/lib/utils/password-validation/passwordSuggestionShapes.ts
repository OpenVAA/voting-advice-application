/**
 * The shapes of the passwords browsers and password managers suggest on the set-password and reset forms, and a generator that turns a shape into a test password with exactly that shape.
 *
 * A shape is recorded at a sitting in a real browser or manager: the suggestion's length, which character classes it contains, the symbol characters seen in it, and the source with its version and operating system. The suggestion itself is never written down. A suggestion that the rule list accepts becomes a row of `RECORDED_SHAPES`; one that the rule list refuses is recorded as a finding in `SITTING`, not as a row, and becomes a row only together with the rule change that lets it pass.
 */

/**
 * The character content of a password: its length, its character classes and the symbol characters it uses.
 */
export interface CharacterShape {
  /** The number of characters. */
  length: number;
  /** Which character classes occur at least once, as the rule list defines them. */
  classes: { lower: boolean; upper: boolean; digit: boolean; symbol: boolean };
  /** The symbol characters seen, e.g. `-`. Only with `classes.symbol`. Default: `-` */
  symbols?: string;
}

/**
 * One browser or password-manager suggestion as recorded at the sitting. It has no field for the password itself.
 */
export interface SuggestionShape extends CharacterShape {
  /** The browser or manager, with its version and operating system, e.g. `Chrome 131 (macOS 15)`. */
  source: string;
  /** The form the suggestion was offered on. */
  surface: 'set-password' | 'reset';
  /** The ISO date of the sitting. */
  recordedOn: string;
}

/**
 * The outcome of one source on one surface at the sitting.
 */
export interface SittingOutcome {
  /** The browser or manager, written exactly as in its `RECORDED_SHAPES` row. */
  source: string;
  /** Whether the source is a browser's own generator or a password manager. */
  kind: 'browser' | 'manager';
  /** The form tried. */
  surface: 'set-password' | 'reset';
  /** `'passes'` when the suggestion was accepted and its shape is recorded; otherwise the id of the finding that records why not (including a manager that was not used). */
  outcome: 'passes' | { finding: string };
}

/**
 * The record of the sitting: its date and one outcome per source and surface.
 */
export interface Sitting {
  /** The ISO date of the sitting. */
  date: string;
  /** Every source's outcome on each surface. */
  outcomes: ReadonlyArray<SittingOutcome>;
}

/**
 * Every suggestion recorded at the sitting that the rule list accepts.
 */
export const RECORDED_SHAPES: ReadonlyArray<SuggestionShape> = [];

/**
 * The sitting's record, or `null` before the sitting.
 */
export const SITTING: Sitting | null = null;

/**
 * A suggestion shape as publicly described, with the verdict the rule list gives it today.
 */
export interface PublicDescribedShape extends CharacterShape {
  /** The browser or manager the description is of. */
  source: string;
  /** Whether the rule list accepts the shape today. */
  expectedToday: boolean;
  /** The enforced rules the shape fails today. */
  failingRules: ReadonlyArray<string>;
  /** Where the description comes from, and how far it is trusted. */
  citation: string;
}

/**
 * The suggestion shapes publicly described before the sitting. The sitting is the authority; these pin today's verdicts so that a rule change shows its effect on them.
 */
export const PUBLIC_DESCRIBED_SHAPES: ReadonlyArray<PublicDescribedShape> = [
  {
    source: 'Safari / iCloud Keychain',
    length: 20,
    classes: { lower: true, upper: true, digit: true, symbol: true },
    symbols: '-',
    expectedToday: true,
    failingRules: [],
    citation:
      'Strong Password: three groups of six separated by `-`, with upper, lower and digit (developer.apple.com/password-rules; stefanjudis.com). Medium confidence.'
  },
  {
    source: 'Chrome',
    length: 15,
    classes: { lower: true, upper: true, digit: true, symbol: false },
    expectedToday: true,
    failingRules: [],
    citation:
      'Upper, lower and digit, with symbols added only when the site is known to require them (Chromium format as described in Mozilla bug 1548393; Google Password Manager blog). Low confidence.'
  },
  {
    source: 'Firefox',
    length: 15,
    classes: { lower: true, upper: true, digit: true, symbol: true },
    expectedToday: true,
    failingRules: [],
    citation: 'Symbols added to generated passwords since Firefox 113 (Mozilla bug 1559986). Low to medium confidence.'
  },
  {
    source: 'Passphrase generators (Bitwarden, 1Password memorable)',
    length: 18,
    classes: { lower: true, upper: false, digit: false, symbol: true },
    symbols: '-',
    expectedToday: true,
    failingRules: [],
    citation:
      'Three or more lowercase words joined by `-`, with capitals and digits off by default (Bitwarden and 1Password generator defaults). Medium confidence.'
  }
];

/**
 * Letters that occur nowhere in an address like `candidate.with.a.long.address@example.org`, in an order with no repeat, so a witness never contains a part of the address.
 */
const LOWER_ALPHABET = 'bfjkquvyz';
const UPPER_ALPHABET = LOWER_ALPHABET.toUpperCase();
const DIGIT_ALPHABET = '0123456789';
const DEFAULT_SYMBOLS = '-';

/**
 * A deterministic password with exactly the shape's length, character classes and symbol characters, with no run of four equal characters and no `@`. It cycles through the present classes, each from its own alphabet.
 *
 * @param shape - The shape to build.
 * @returns The witness.
 * @throws If the shape has no class, is shorter than its number of classes, gives symbols without the symbol class or symbols that are letters or digits, or is symbol-only with one symbol character (its witness would be one run).
 */
export function witnessOf(shape: CharacterShape): string {
  const { length, classes } = shape;
  if (shape.symbols !== undefined && !classes.symbol) throw new Error('Symbols are given without the symbol class.');
  const symbols = shape.symbols ?? DEFAULT_SYMBOLS;
  if (symbols === '' || [...symbols].some((character) => /[0-9]/.test(character) || isLetter(character)))
    throw new Error(`Not a set of symbol characters: ${symbols}`);
  const alphabets = [
    classes.lower ? LOWER_ALPHABET : undefined,
    classes.upper ? UPPER_ALPHABET : undefined,
    classes.digit ? DIGIT_ALPHABET : undefined,
    classes.symbol ? symbols : undefined
  ].filter((alphabet): alphabet is string => alphabet !== undefined);
  if (alphabets.length === 0) throw new Error('A shape needs at least one character class.');
  if (!Number.isInteger(length) || length < alphabets.length)
    throw new Error(`A length of ${length} cannot hold ${alphabets.length} character classes.`);
  if (alphabets.length === 1 && new Set(alphabets[0]).size === 1 && length >= 4)
    throw new Error('A symbol-only shape with one symbol character has no witness without a run.');
  let witness = '';
  for (let i = 0; i < length; i++) {
    const alphabet = alphabets[i % alphabets.length];
    const round = Math.floor(i / alphabets.length);
    witness += [...alphabet][round % [...alphabet].length];
  }
  return witness;
}

function isLetter(character: string): boolean {
  return character.toLowerCase() !== character.toUpperCase();
}
