import { describe, expect, it } from 'vitest';
import { localizeRangeLabels } from './localizeRangeLabels';

/** A Finnish request of a project whose default locale is English. */
const IN_FI = { locale: 'fi', defaultLocale: 'en', locales: ['en', 'fi', 'sv'] };

describe('localizeRangeLabels', () => {
  it('resolves each label to the requested locale, falling back to the default locale', () => {
    const customData = {
      rangeLabels: { top: { en: 'Most important', fi: 'Tärkein' }, bottom: { en: 'Least important' } }
    };
    expect(localizeRangeLabels(customData, IN_FI)).toEqual({
      rangeLabels: { top: 'Tärkein', bottom: 'Least important' }
    });
  });

  it('falls back to the first locale stored when neither the requested nor the default locale is', () => {
    expect(localizeRangeLabels({ rangeLabels: { top: { sv: 'Viktigast' } } }, IN_FI)).toEqual({
      rangeLabels: { top: 'Viktigast' }
    });
  });

  it('drops a label stored only in a locale the project does not offer', () => {
    expect(localizeRangeLabels({ rangeLabels: { top: { et: 'Olulisim' } } }, IN_FI)).toEqual({});
  });

  it('keeps a plain string label as it is', () => {
    expect(localizeRangeLabels({ rangeLabels: { top: 'Top', bottom: 'Bottom' } }, IN_FI)).toEqual({
      rangeLabels: { top: 'Top', bottom: 'Bottom' }
    });
  });

  it('drops a blank or non-string label and keeps the other one', () => {
    expect(localizeRangeLabels({ rangeLabels: { top: '  ', bottom: 'Bottom' } }, IN_FI)).toEqual({
      rangeLabels: { bottom: 'Bottom' }
    });
    expect(localizeRangeLabels({ rangeLabels: { top: 5, bottom: { en: 'Bottom' } } }, IN_FI)).toEqual({
      rangeLabels: { bottom: 'Bottom' }
    });
    expect(localizeRangeLabels({ rangeLabels: { top: { fi: 7 }, bottom: 'Bottom' } }, IN_FI)).toEqual({
      rangeLabels: { bottom: 'Bottom' }
    });
  });

  it('drops rangeLabels when neither label survives, or when it is not an object', () => {
    expect(localizeRangeLabels({ rangeLabels: { top: '', bottom: null }, allowOpen: true }, IN_FI)).toEqual({
      allowOpen: true
    });
    expect(localizeRangeLabels({ rangeLabels: 'Top' }, IN_FI)).toEqual({});
    expect(localizeRangeLabels({ rangeLabels: ['Top', 'Bottom'] }, IN_FI)).toEqual({});
    expect(localizeRangeLabels({ rangeLabels: null }, IN_FI)).toEqual({});
  });

  it('leaves custom data without rangeLabels unchanged and keeps the other keys', () => {
    const customData = { allowOpen: false, maxSelections: 3 };
    expect(localizeRangeLabels(customData, IN_FI)).toEqual({ allowOpen: false, maxSelections: 3 });
    expect(localizeRangeLabels({ rangeLabels: { top: 'Top' }, maxSelections: 3 }, IN_FI)).toEqual({
      rangeLabels: { top: 'Top' },
      maxSelections: 3
    });
  });

  it('does not mutate its input', () => {
    const customData = { rangeLabels: { top: { en: 'Top' }, bottom: 5 } };
    localizeRangeLabels(customData, { ...IN_FI, locale: 'en' });
    expect(customData).toEqual({ rangeLabels: { top: { en: 'Top' }, bottom: 5 } });
  });
});
