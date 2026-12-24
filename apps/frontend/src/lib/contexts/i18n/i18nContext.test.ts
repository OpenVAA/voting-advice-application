/**
 * The i18n context's `locales` is the project's offered list, taken once at init as a plain array, so the components that destructure it read a stable value.
 *
 * The Svelte context itself is replaced by a plain init, so the context's value is built outside a component.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { locales as pool, setProjectLocales } from '#lib/i18n/init.ts';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { initI18nContext } from './i18nContext';

vi.mock('../utils/defineContext', () => ({
  defineContext: () => ({
    get: () => undefined,
    init: <TContext>(create: () => TContext) => create()
  })
}));

describe('initI18nContext', () => {
  it("takes the project's offered locales", () => {
    const context = runInI18nScope({ overrides: {} }, () => {
      setProjectLocales(['fi', 'en']);
      return initI18nContext();
    });
    expect(context.locales).toEqual(['fi', 'en']);
  });

  it('takes the pool when the project names no list', () => {
    const context = runInI18nScope({ overrides: {} }, () => initI18nContext());
    expect(context.locales).toEqual(pool);
  });

  it('holds a plain array of its own, not a getter or the pool itself', () => {
    const context = runInI18nScope({ overrides: {} }, () => initI18nContext());
    const descriptor = Object.getOwnPropertyDescriptor(context, 'locales');
    expect(descriptor?.get).toBeUndefined();
    expect(Array.isArray(descriptor?.value)).toBe(true);
    expect(context.locales).not.toBe(pool);
  });
});
