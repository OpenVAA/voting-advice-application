/**
 * The project's offered locales in the request-scoped i18n state.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { getProjectLocales, isProjectLocale, locales, setProjectLocales } from '../';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('the offered locales of a project', () => {
  it('are the pool when the scope names none', () => {
    runInI18nScope({ overrides: {} }, () => {
      expect(getProjectLocales()).toEqual(locales);
    });
  });

  it('are the list written into the scope, in the order given', () => {
    runInI18nScope({ overrides: {} }, () => {
      expect(setProjectLocales(['fi', 'en'])).toBe(true);
      expect(getProjectLocales()).toEqual(['fi', 'en']);
      expect(isProjectLocale('sv')).toBe(false);
      expect(isProjectLocale('fi')).toBe(true);
      expect(isProjectLocale(undefined)).toBe(false);
    });
  });

  it('drop an entry outside the pool', () => {
    runInI18nScope({ overrides: {} }, () => {
      expect(setProjectLocales(['fi', 'xx'])).toBe(true);
      expect(getProjectLocales()).toEqual(['fi']);
    });
  });

  it.each([[[]], [['xx']], [null], [undefined]])('restore the pool for %j', (list) => {
    runInI18nScope({ overrides: {} }, () => {
      setProjectLocales(['fi']);
      expect(setProjectLocales(list)).toBe(false);
      expect(getProjectLocales()).toEqual(locales);
    });
  });

  it('belong to their own request when two interleave', async () => {
    const seen: Record<string, Array<ReadonlyArray<string>>> = { a: [], b: [] };
    await Promise.all([
      runInI18nScope({ overrides: {} }, async () => {
        setProjectLocales(['fi']);
        await delay(10);
        seen.a.push(getProjectLocales());
        await delay(10);
        seen.a.push(getProjectLocales());
      }),
      runInI18nScope({ overrides: {} }, async () => {
        await delay(5);
        setProjectLocales(['sv', 'en']);
        await delay(10);
        seen.b.push(getProjectLocales());
      })
    ]);
    expect(seen.a).toEqual([['fi'], ['fi']]);
    expect(seen.b).toEqual([['sv', 'en']]);
  });

  it('are the pool outside a request, where nothing is written', () => {
    expect(setProjectLocales(['fi'])).toBe(true);
    expect(getProjectLocales()).toEqual(locales);
  });
});
