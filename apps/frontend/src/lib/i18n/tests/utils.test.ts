import { expect, test } from 'vitest';
import { getDefaultLocale, translate } from '../';

test('translate', () => {
  const defLocale = getDefaultLocale();
  const strings: LocalizedString = {
    [defLocale]: 'Default',
    'foo-bar': 'Foo',
    bar: 'Bar',
    empty: ''
  };
  expect(translate(strings, 'bar'), 'Exact locale match').toEqual(strings.bar);
  expect(translate(strings, 'foo'), 'Soft locale match').toEqual(strings['foo-bar']);
  expect(translate(strings, 'MISSING'), 'Default match').toEqual(strings[defLocale]);
  expect(translate(strings, 'empty'), 'Default match when target locale value is empty string').toEqual(
    strings[defLocale]
  );
  expect(translate({}, 'foo'), 'Empty string').toEqual('');
  expect(translate(null, 'foo'), 'Empty string').toEqual('');
});
