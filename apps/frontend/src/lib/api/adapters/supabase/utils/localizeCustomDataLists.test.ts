import { describe, expect, it } from 'vitest';
import { localizeCustomDataLists } from './localizeCustomDataLists';
import type { PickLocalizedOptions } from '@openvaa/core';

const FI = [{ type: 'likertPros', arguments: [{ content: 'Puolesta' }] }];
const SV = [{ type: 'likertPros', arguments: [{ content: 'För' }] }];

/**
 * The options of a read, of a project that defaults to English and offers every locale these cases store.
 */
function localeOptions(
  locale: string,
  defaultLocale = 'en',
  locales: ReadonlyArray<string> = ['en', 'fi', 'sv']
): Required<PickLocalizedOptions> {
  return { locale, defaultLocale, locales };
}

describe('localizeCustomDataLists', () => {
  it('resolves each locale-keyed list to the requested locale and keeps the other keys', () => {
    const customData = {
      arguments: { fi: FI, sv: SV },
      terms: { fi: [], sv: [{ triggers: ['x'], content: 'y' }] },
      allowOpen: true
    };
    expect(localizeCustomDataLists(customData, localeOptions('sv', 'fi'))).toEqual({
      arguments: SV,
      terms: [{ triggers: ['x'], content: 'y' }],
      allowOpen: true
    });
  });

  it('falls back to the default locale, then to the first locale stored', () => {
    expect(localizeCustomDataLists({ arguments: { fi: FI, sv: SV } }, localeOptions('en', 'sv'))).toEqual({
      arguments: SV
    });
    expect(localizeCustomDataLists({ infoSections: { fi: FI } }, localeOptions('en', 'sv'))).toEqual({
      infoSections: FI
    });
  });

  it('keeps a list stored without locales as it is, for every locale', () => {
    expect(localizeCustomDataLists({ arguments: FI }, localeOptions('sv', 'fi'))).toEqual({ arguments: FI });
  });

  it('leaves out a value that is neither a list nor a locale-keyed list', () => {
    expect(localizeCustomDataLists({ terms: { fi: 'text' }, infoSections: null }, localeOptions('fi', 'fi'))).toEqual(
      {}
    );
  });

  it('does not mutate its input', () => {
    const customData = { arguments: { fi: FI } };
    localizeCustomDataLists(customData, localeOptions('fi', 'fi'));
    expect(customData).toEqual({ arguments: { fi: FI } });
  });

  it('leaves out a list stored only in a locale outside the offered ones', () => {
    expect(localizeCustomDataLists({ arguments: { sv: SV } }, localeOptions('en', 'en', ['en', 'fi']))).toEqual({});
    expect(localizeCustomDataLists({ arguments: { sv: SV } }, localeOptions('en'))).toEqual({ arguments: SV });
  });

  it('resolves a locale-keyed filling info to the text of the requested locale', () => {
    expect(
      localizeCustomDataLists(
        { fillingInfo: { fi: 'Enintään 100 merkkiä.', sv: 'Högst 100 tecken.' } },
        localeOptions('sv', 'fi')
      )
    ).toEqual({
      fillingInfo: 'Högst 100 tecken.'
    });
  });

  it('keeps a plain filling info for every locale and leaves out one that is not a text', () => {
    expect(localizeCustomDataLists({ fillingInfo: 'Max 100.' }, localeOptions('sv', 'fi'))).toEqual({
      fillingInfo: 'Max 100.'
    });
    expect(localizeCustomDataLists({ fillingInfo: { fi: ['x'] }, maxlength: 100 }, localeOptions('fi', 'fi'))).toEqual({
      maxlength: 100
    });
  });

  it('leaves out a language model’s items until an administrator has approved them', () => {
    const ai = { model: 'm', generatedAt: '2026-01-01T00:00:00.000Z' };
    const written = { title: 'By a person', content: 'a' };
    const draft = { title: 'Draft', content: 'b', ai: { ...ai, approved: false } };
    const unmarked = { title: 'No approval recorded', content: 'c', ai };
    const malformed = { title: 'Malformed mark', content: 'd', ai: 'yes' };
    const approved = { title: 'Approved', content: 'e', ai: { ...ai, approved: true } };
    expect(
      localizeCustomDataLists(
        {
          infoSections: { fi: [written, draft, unmarked, malformed, approved] },
          arguments: { fi: [{ ...FI[0], ai: { ...ai, approved: false } }] },
          terms: { fi: [{ triggers: ['x'], content: 'y', ai: { ...ai, approved: true } }] }
        },
        localeOptions('fi')
      )
    ).toEqual({
      infoSections: [written, approved],
      arguments: [],
      terms: [{ triggers: ['x'], content: 'y', ai: { ...ai, approved: true } }]
    });
  });
});
