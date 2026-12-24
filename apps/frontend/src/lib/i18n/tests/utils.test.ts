import { expect, test } from 'vitest';
import { getDefaultLocale, locales, translate } from '../';

test('translate', () => {
  const defLocale = getDefaultLocale();
  const [other, empty] = locales.filter((locale) => locale !== defLocale);
  const strings: LocalizedString = {
    [defLocale]: 'Default',
    [other]: 'Other',
    [empty]: ''
  };
  expect(translate(strings, other), 'Exact locale match').toEqual(strings[other]);
  expect(translate(strings, `${other}-XX`), 'Soft locale match').toEqual(strings[other]);
  expect(translate(strings, 'MISSING'), 'Default match').toEqual(strings[defLocale]);
  expect(translate(strings, empty), 'Default match when target locale value is empty string').toEqual(
    strings[defLocale]
  );
  expect(translate({ [defLocale]: 'Default', 'not-offered': 'Hidden' }, 'not-offered'), 'Not offered').toEqual(
    strings[defLocale]
  );
  expect(translate({}, 'foo'), 'Empty string').toEqual('');
  expect(translate(null, 'foo'), 'Empty string').toEqual('');
});
