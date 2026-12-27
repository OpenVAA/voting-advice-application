import { describe, expect, it } from 'vitest';
import { match } from './extPage';

/**
 * Unit test for the `extPage` SvelteKit param matcher, the name segment of a downstream's Admin App pages and API endpoints.
 *
 * Accept-set: a name matching the contract's name pattern and not reserved. A prototype name such as `constructor` matches the pattern and is accepted here; the page and endpoint registries, which have no prototype, refuse it.
 */
describe('extPage matcher', () => {
  it.each([
    ['a plain name', 'overview', true],
    ['one letter', 'a', true],
    ['a hyphen and a digit', 'a-1', true],
    ['forty characters', `a${'b'.repeat(39)}`, true],
    ['a prototype name the pattern admits', 'constructor', true],
    ['an upper-case letter', 'A', false],
    ['a leading digit', '1a', false],
    ['a leading hyphen', '-a', false],
    ['forty-one characters', `a${'b'.repeat(40)}`, false],
    ['an underscore', 'a_b', false],
    ['__proto__', '__proto__', false],
    ['toString', 'toString', false],
    ['the empty string', '', false],
    ['the reserved name build', 'build', false],
    ['the reserved name node_modules', 'node_modules', false]
  ])('%s: match(%p) === %p', (_label, input, expected) => {
    expect(match(input)).toBe(expected);
  });
});
