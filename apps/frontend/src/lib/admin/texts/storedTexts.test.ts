/** What of a stored customization counts as a project's own text, and what a save of new texts writes. */
import { describe, expect, it } from 'vitest';
import { changedTexts, expectedTexts, storedTextsOf } from './storedTexts';

it('reads only the texts of the stored overrides', () => {
  expect(
    storedTextsOf({ translationOverrides: { a: { en: 'A', fi: '', sv: 3 }, b: { en: '' }, c: 'x', d: null }, faq: [] })
  ).toEqual({ a: { en: 'A' } });
  expect(storedTextsOf(null)).toEqual({});
  expect(storedTextsOf({ translationOverrides: [] })).toEqual({});
});

describe('changedTexts', () => {
  const TEXT = { shipped: { en: 'One', fi: 'Yksi' } };

  it('writes a text that differs from the shipped one', () => {
    expect(changedTexts(TEXT, expectedTexts(undefined, ['en', 'fi']), { en: 'First', fi: 'Yksi' })).toEqual({
      en: 'First'
    });
  });

  it('removes one that is blank or equals the shipped one', () => {
    const own = expectedTexts({ en: 'First', fi: 'Eka' }, ['en', 'fi']);
    expect(changedTexts(TEXT, own, { en: 'One', fi: ' ' })).toEqual({ en: null, fi: null });
  });

  it('leaves out what is unchanged, not given or not expected', () => {
    expect(changedTexts(TEXT, { en: 'First', fi: null }, { en: 'First', sv: 'Ett' })).toEqual({});
  });
});
