import { describe, expect, it } from 'vitest';
import { match } from './extPage';
import { ADMIN_PAGE_NAME_PATTERN, ADMIN_RESERVED_PAGE_NAMES } from '../../../../extensionContract.js';

/**
 * Unit test for the `extPage` SvelteKit param matcher, the page segment of the Admin App's downstream pages.
 *
 * Accept-set: a name matching the contract's page-name pattern and not reserved. A prototype name such as `constructor` matches the pattern and is accepted here; the page registry, which has no prototype, refuses it.
 */
describe('extPage matcher', () => {
  it('reads its rule from the contract', () => {
    expect(ADMIN_PAGE_NAME_PATTERN).toBe('^[a-z][a-z0-9-]{0,39}$');
    expect(ADMIN_RESERVED_PAGE_NAMES).toEqual(['build', 'node_modules']);
  });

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
