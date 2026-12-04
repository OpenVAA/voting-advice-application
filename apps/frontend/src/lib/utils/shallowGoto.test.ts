import { describe, expect, it } from 'vitest';
import { isShallowGoto } from './shallowGoto';
import type { NavigationType } from '$app/navigation';

/**
 * Specification for the shallow-goto predicate the navigation hooks return early on.
 *
 * The table covers every navigation type with `shallow` true and false, and only a shallow `goto` is skipped. The shallow `popstate` row is false: a back/forward traversal reaches the hooks only when it crosses to another page, which is loaded and rendered, so the hooks must handle it.
 */
const CASES: Array<[string, NavigationType, boolean, boolean]> = [
  ['enter, shallow', 'enter', true, false],
  ['enter, not shallow', 'enter', false, false],
  ['form, shallow', 'form', true, false],
  ['form, not shallow', 'form', false, false],
  ['leave, shallow', 'leave', true, false],
  ['leave, not shallow', 'leave', false, false],
  ['link, shallow', 'link', true, false],
  ['link, not shallow', 'link', false, false],
  ['goto, shallow', 'goto', true, true],
  ['goto, not shallow', 'goto', false, false],
  ['popstate, shallow', 'popstate', true, false],
  ['popstate, not shallow', 'popstate', false, false]
];

describe('isShallowGoto', () => {
  it.each(CASES)('%s', (_label, type, shallow, expected) => {
    expect(isShallowGoto({ type, shallow })).toBe(expected);
  });
});
