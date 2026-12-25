import { describe, expect, it } from 'vitest';
import { projectTextOf } from '../projectText';

const PROJECT = { defaultLocale: 'fi', locales: ['sv', 'fi', 'en'] };

function shown(key: string, own: Record<string, string> | undefined, locale: string) {
  return projectTextOf(key, own, { ...PROJECT, locale });
}

describe('projectTextOf', () => {
  it.each([
    ['the asked locale first', { en: 'A', fi: 'B', sv: 'C' }, 'sv'],
    ['then the default locale', { en: 'A', fi: 'B' }, 'fi'],
    ['then the first offered locale by code', { en: 'A', sv: '' }, 'en'],
    ['a blank text counts as none', { sv: '', fi: '', en: 'A' }, 'en']
  ])('gives a dynamic text in %s', (_, own, locale) => {
    expect(shown('dynamic.appName', own, 'sv')).toEqual({
      text: own[locale as 'en'],
      locale
    });
  });

  it('gives none that is stored only in a locale the project does not offer, or not at all', () => {
    expect(shown('dynamic.appName', { da: 'A' }, 'sv')).toBeUndefined();
    expect(shown('dynamic.appName', undefined, 'sv')).toBeUndefined();
  });

  it('gives an interface text in its own locale alone', () => {
    expect(shown('common.next', { fi: 'B' }, 'sv')).toBeUndefined();
    expect(shown('common.next', { fi: 'B' }, 'fi')).toEqual({
      text: 'B',
      locale: 'fi'
    });
  });
});
