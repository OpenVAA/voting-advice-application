import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComponentContextProvider } from './componentContext.svelte';
import type { ComponentContext } from './componentContext.type';

// `getI18nContext()` reads from a Svelte context in production. Mock the i18n module so it returns a deterministic plain object literal `{ locale, locales, t, translate }` — all OWN properties, mirroring the real factory's return shape — so the provider's `Object.assign(this, getI18nContext())` copies them onto the instance as own (spread-safe) properties.
const i18n = {
  locale: 'en',
  locales: ['en', 'fi'] as ReadonlyArray<string>,
  t: vi.fn((key: string) => key),
  translate: vi.fn((s: unknown) => String(s))
};
vi.mock('../i18n', () => ({
  getI18nContext: () => i18n
}));

describe('ComponentContextProvider', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  // The i18n members are OWN enumerable properties, so `{ ...instance }` carries all four.
  it('exposes locale/locales/t/translate as own properties surviving the spread', () => {
    const spread = { ...new ComponentContextProvider() };
    expect('locale' in spread).toBe(true);
    expect('locales' in spread).toBe(true);
    expect('t' in spread).toBe(true);
    expect('translate' in spread).toBe(true);
    // Values copied verbatim from the i18n surface.
    expect(spread.locale).toBe('en');
    expect(spread.locales).toEqual(['en', 'fi']);
    expect(typeof spread.t).toBe('function');
    expect(typeof spread.translate).toBe('function');
  });

  it('structurally satisfies ComponentContext', () => {
    const instance: ComponentContext = new ComponentContextProvider();
    expect(typeof instance.t).toBe('function');
    expect(typeof instance.translate).toBe('function');
    expect(typeof instance.locale).toBe('string');
    expect(Array.isArray(instance.locales)).toBe(true);
  });
});
