import { staticSettings } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { isPoolLocale } from './init';
import { defaultLocaleFirst, effectiveProjectLocales } from './projectLocales';
import type { StoredProjectLocales } from './projectLocales';

const POOL = ['en', 'fi', 'sv'];

function effective(stored: StoredProjectLocales | null) {
  return effectiveProjectLocales(stored, POOL, 'en');
}

describe('effectiveProjectLocales', () => {
  it('offers the whole pool and the static default when nothing is stored', () => {
    expect(effective(null)).toEqual({
      value: { defaultLocale: 'en', locales: ['en', 'fi', 'sv'] },
      dropped: [],
      emptied: false
    });
  });

  it('offers the whole pool for a NULL stored list', () => {
    expect(effective({ defaultLocale: 'fi', locales: null }).value).toEqual({
      defaultLocale: 'fi',
      locales: ['en', 'fi', 'sv']
    });
  });

  it('orders the offered locales as the pool does', () => {
    expect(effective({ defaultLocale: 'fi', locales: ['sv', 'fi'] }).value).toEqual({
      defaultLocale: 'fi',
      locales: ['fi', 'sv']
    });
  });

  it('drops and reports stored entries outside the pool', () => {
    const result = effective({ defaultLocale: 'fi', locales: ['fi', 'da', 'xx'] });
    expect(result.value.locales).toEqual(['fi']);
    expect(result.dropped).toEqual(['da', 'xx']);
    expect(result.emptied).toBe(false);
  });

  it('offers the pool and the static default when every stored entry is dropped', () => {
    expect(effective({ defaultLocale: 'da', locales: ['da'] })).toEqual({
      value: { defaultLocale: 'en', locales: ['en', 'fi', 'sv'] },
      dropped: ['da'],
      emptied: true
    });
  });

  it('falls back to the first offered locale when neither default is offered', () => {
    expect(effective({ defaultLocale: 'da', locales: ['fi', 'sv'] }).value.defaultLocale).toBe('fi');
  });

  it('keeps an offered stored default, and uses the static default for a missing one', () => {
    expect(effective({ defaultLocale: 'sv', locales: ['en', 'sv'] }).value.defaultLocale).toBe('sv');
    expect(effective({ defaultLocale: null, locales: ['en', 'sv'] }).value.defaultLocale).toBe('en');
  });

  it('a subset the writers accept is served as stored, and an entry they refuse is dropped', () => {
    const pool = staticSettings.supportedLocales.map(({ code }) => code);
    expect(pool.every(isPoolLocale)).toBe(true);
    expect(pool.length).toBeGreaterThanOrEqual(2);
    const subset = [pool[1], pool[0]];
    expect(effectiveProjectLocales({ defaultLocale: pool[1], locales: subset }, pool, pool[0])).toEqual({
      value: { defaultLocale: pool[1], locales: [pool[0], pool[1]] },
      dropped: [],
      emptied: false
    });
    expect(isPoolLocale('xx')).toBe(false);
    expect(effectiveProjectLocales({ defaultLocale: pool[1], locales: [...subset, 'xx'] }, pool, pool[0])).toEqual({
      value: { defaultLocale: pool[1], locales: [pool[0], pool[1]] },
      dropped: ['xx'],
      emptied: false
    });
  });
});

describe('defaultLocaleFirst', () => {
  it('puts the default before the others, which keep their order', () => {
    expect(defaultLocaleFirst({ defaultLocale: 'fi', locales: ['en', 'fi', 'sv'] })).toEqual(['fi', 'en', 'sv']);
  });
});
