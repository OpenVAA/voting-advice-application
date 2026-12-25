import { TYPE } from '@formatjs/icu-messageformat-parser';
import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getLocale, locales } from '#lib/paraglide/runtime.js';
import { ARGUMENT_TYPES, clearOverrides, getOverride, overrideLang, REQUIRED_TYPES, setOverrides } from '../overrides';

const locale = getLocale();
const otherLocale = locales.find((candidate) => candidate !== locale)!;

describe('Runtime override wrapper', () => {
  beforeEach(() => {
    clearOverrides();
  });

  test('getOverride returns undefined when no overrides set', () => {
    expect(getOverride('dynamic.appName')).toBeUndefined();
  });

  test('setOverrides + getOverride returns override value', () => {
    setOverrides(locale, { dynamic: { appName: 'My Custom VAA' } });
    expect(getOverride('dynamic.appName')).toBe('My Custom VAA');
  });

  test('an override written in another language is formatted in it and carries it as its lang', () => {
    setOverrides(locale, { dynamic: { count: '{n, number}' }, common: { next: 'Go' } }, { 'dynamic.count': 'fi' });
    expect(getOverride('dynamic.count', { n: 1234.5 })).toBe(new Intl.NumberFormat('fi').format(1234.5));
    expect(overrideLang('dynamic.count')).toBe('fi');
    expect(overrideLang('common.next')).toBeUndefined();
    clearOverrides();
    expect(overrideLang('dynamic.count')).toBeUndefined();
  });

  test('getOverride returns undefined for non-overridden key', () => {
    setOverrides(locale, { dynamic: { appName: 'My Custom VAA' } });
    expect(getOverride('dynamic.otherKey')).toBeUndefined();
  });

  test('getOverride handles ICU plural in override string', () => {
    setOverrides(locale, {
      results: { numShown: '{numShown, plural, =0 {None} =1 {One item} other {# items}}' }
    });
    expect(getOverride('results.numShown', { numShown: 0 })).toBe('None');
    expect(getOverride('results.numShown', { numShown: 1 })).toBe('One item');
    expect(getOverride('results.numShown', { numShown: 5 })).toBe('5 items');
  });

  test('getOverride returns undefined on an ICU parse error, so t() falls back to the message', () => {
    setOverrides(locale, { bad: { key: '{broken, plural, }' } });
    expect(getOverride('bad.key', { broken: 1 })).toBeUndefined();
    expect(getOverride('bad.key')).toBeUndefined();
  });

  test('getOverride fills an argument omitted from the params with an empty string', () => {
    setOverrides(locale, { greeting: 'Hi {name}!' });
    expect(getOverride('greeting')).toBe('Hi !');
    expect(getOverride('greeting', {})).toBe('Hi !');
  });

  test('getOverride fills only the arguments the params omit', () => {
    setOverrides(locale, { greeting: 'Hi {name} and {other}!' });
    expect(getOverride('greeting', { name: 'A' })).toBe('Hi A and !');
    expect(getOverride('greeting', { name: 'A', other: null })).toBe('Hi A and !');
  });

  test('getOverride returns undefined when a plural count is omitted, so t() falls back to the message', () => {
    setOverrides(locale, {
      items: '{count, plural, one {# item} other {# items}}',
      place: '{n, selectordinal, one {#st} other {#th}}'
    });
    expect(getOverride('items')).toBeUndefined();
    expect(getOverride('items', { count: null })).toBeUndefined();
    expect(getOverride('place')).toBeUndefined();
  });

  test('getOverride returns undefined when a number argument is omitted, so t() falls back to the message', () => {
    setOverrides(locale, { total: 'Total: {x, number}' });
    expect(getOverride('total')).toBeUndefined();
    expect(getOverride('total', { x: 3 })).toBe('Total: 3');
  });

  test("getOverride returns undefined when one of a repeated argument's uses is a plural", () => {
    setOverrides(locale, { mixed: '{count} / {count, plural, one {# item} other {# items}}' });
    expect(getOverride('mixed')).toBeUndefined();
  });

  test('getOverride reaches the catch-all of a select with its selector omitted', () => {
    setOverrides(locale, { choice: '{choice, select, a {A} other {Other}}' });
    expect(getOverride('choice')).toBe('Other');
  });

  test('getOverride fills an argument nested in a select option', () => {
    setOverrides(locale, { nested: '{choice, select, a {A {name}} other {Other {name}}}' });
    expect(getOverride('nested', { choice: 'a' })).toBe('A ');
  });

  test('getOverride returns undefined when a date argument is omitted, so t() falls back to the message', () => {
    setOverrides(locale, { when: 'On {d, date, short}' });
    expect(getOverride('when')).toBeUndefined();
  });

  test('getOverride returns an override without arguments as written', () => {
    setOverrides(locale, { plain: "It's fine" });
    expect(getOverride('plain')).toBe("It's fine");
    expect(getOverride('plain', { x: 1 })).toBe("It's fine");
  });

  test('getOverride resolves ICU quoting in an override without arguments', () => {
    setOverrides(locale, { quoted: "It''s '{fine}'" });
    expect(getOverride('quoted')).toBe("It's {fine}");
    expect(getOverride('quoted', { x: 1 })).toBe("It's {fine}");
  });

  test('getOverride keeps HTML tags as literal text', () => {
    setOverrides(locale, { html: '<p>Custom</p>', htmlArg: '<p>Hi {name}</p> <a href="x">link</a>' });
    expect(getOverride('html')).toBe('<p>Custom</p>');
    expect(getOverride('htmlArg', { name: 'A' })).toBe('<p>Hi A</p> <a href="x">link</a>');
    expect(getOverride('htmlArg')).toBe('<p>Hi </p> <a href="x">link</a>');
  });

  test('clearOverrides removes all overrides', () => {
    setOverrides(locale, { dynamic: { appName: 'Custom' } });
    expect(getOverride('dynamic.appName')).toBe('Custom');
    clearOverrides();
    expect(getOverride('dynamic.appName')).toBeUndefined();
  });

  test('overrides are locale-scoped', () => {
    setOverrides(locale, { dynamic: { appName: 'Current Custom' } });
    setOverrides(otherLocale, { dynamic: { appName: 'Other Custom' } });
    expect(getOverride('dynamic.appName')).toBe('Current Custom');
  });
});

describe('A translation override that cannot be formatted', () => {
  const secret = 'p@x-secret';

  beforeEach(() => {
    clearOverrides();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Spy on the log levels an unformattable override may reach. */
  function spyOnLog() {
    return {
      warn: vi.spyOn(log, 'warn').mockImplementation(() => undefined),
      debug: vi.spyOn(log, 'debug').mockImplementation(() => undefined)
    };
  }

  test.each([
    ['cannot be parsed', '{count, plural, one {x}', { secret }],
    ['cannot be formatted with the params given', '{when, date}', { when: secret }]
  ])('is logged at warn naming the key, without the params, when it %s', (_, template, params) => {
    setOverrides(locale, { broken: { key: template } });
    const logged = spyOnLog();

    expect(getOverride('broken.key', params)).toBeUndefined();

    expect(logged.warn).toHaveBeenCalledTimes(1);
    expect(logged.debug).not.toHaveBeenCalled();
    const [message, context] = logged.warn.mock.calls[0];
    expect(message).toEqual(expect.any(String));
    expect(context).toEqual(expect.objectContaining({ key: 'broken.key' }));
    expect(context).not.toHaveProperty('params');
    expect(JSON.stringify(logged.warn.mock.calls)).not.toContain(secret);
  });

  test('is logged once per locale, key and template, however often it is read', () => {
    setOverrides(locale, { repeated: '{n, plural, one {x}' });
    const logged = spyOnLog();

    for (let i = 0; i < 3; i++) expect(getOverride('repeated')).toBeUndefined();
    clearOverrides();
    setOverrides(locale, { repeated: '{n, plural, one {x}' });
    expect(getOverride('repeated')).toBeUndefined();
    expect(logged.warn).toHaveBeenCalledTimes(1);

    setOverrides(locale, { repeated: '{n, plural, other {y}' });
    expect(getOverride('repeated')).toBeUndefined();
    expect(logged.warn).toHaveBeenCalledTimes(2);
  });

  test('leaves out the message of a format error, which may quote an argument value', () => {
    setOverrides(locale, { total: 'Total: {x, number}' });
    const logged = spyOnLog();
    const throwing = {
      valueOf(): number {
        throw new TypeError(`Cannot read ${secret}`);
      }
    };

    expect(getOverride('total', { x: throwing })).toBeUndefined();

    expect(logged.warn).toHaveBeenCalledTimes(1);
    expect(logged.warn.mock.calls[0][1]).toEqual({ key: 'total', error: 'TypeError' });
    expect(JSON.stringify(logged.warn.mock.calls)).not.toContain(secret);
  });
});

describe('ICU element types of the override formatter', () => {
  test('are named by the parser TYPE enum and keep the element types the formatter has always read', () => {
    expect(ARGUMENT_TYPES).toEqual(
      new Set([TYPE.argument, TYPE.number, TYPE.date, TYPE.time, TYPE.select, TYPE.plural])
    );
    expect(REQUIRED_TYPES).toEqual(new Set([TYPE.number, TYPE.date, TYPE.time, TYPE.plural]));
    expect([...ARGUMENT_TYPES].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...REQUIRED_TYPES].sort()).toEqual([2, 3, 4, 6]);
  });
});
