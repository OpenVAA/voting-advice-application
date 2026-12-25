/**
 * What makes a project's own text unusable, and that no shipped text breaks a rule of its own.
 */
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXT_CATALOG } from '#lib/testing/__mocks__/text-catalog.ts';
import { appOfText, parametersOf, textProblems } from './textRules';
import { readTextCatalog } from '../../../../scripts/i18n/textCatalog.ts';

function codes(key: string, text: string, locale = 'en'): Array<string> {
  return textProblems(text, locale, TEXT_CATALOG[key]).map(({ code, params }) =>
    params && 'names' in params ? `${code} ${params.names}` : code
  );
}

describe('textProblems', () => {
  it.each([
    ['common.next', 'Forward', []],
    ['common.next', 'Forward {step}', ['unknownParameters {step}']],
    ['common.next', 'Forward <script>x</script>', ['unknownTags <script>']],
    ['common.greeting', 'Hi {name}, <b>hello</b>', []],
    ['common.greeting', 'Hi', ['missingParameters {name}']],
    ['common.greeting', "Hi '{name}'", ['quoted {name}']],
    ['common.greeting', 'Hi {name', ['syntax']],
    ['common.greeting', 'Hi {name}, <b>hello', ['unbalancedTags <b>']],
    ['common.greeting', '{name, plural, other {x}}', ['misusedParameters {name}']],
    ['results.count', '{count, plural, =0 {None} other {# results}}', []],
    ['results.count', '{count, plural, =1 {1 result}}', ['missingOther']],
    ['results.count', '{count} results', []],
    ['privacy.date', 'Given {day}.', ['misusedParameters {day}']],
    ['privacy.date', 'On {day, date, long}', []],
    ['accountAccess.signIn.subject', "It's {appName}", []],
    ['accountAccess.signIn.subject', '{appName}\nlink', ['lineBreak']],
    ['accountAccess.signIn.subject', `{appName} ${'x'.repeat(40)}`, ['tooLong']]
  ])('%s as "%s" has the problems %j', (key, text, expected) => {
    expect(codes(key, text)).toEqual(expected);
  });

  it('says where a text cannot be read', () => {
    const [problem] = textProblems('Hi {name', 'en', TEXT_CATALOG['common.greeting']);
    expect(problem).toMatchObject({ code: 'syntax', params: { position: expect.any(Number) } });
  });

  it('takes a parameter that only another language uses', () => {
    const text = { shipped: { en: 'One', fi: 'Yksi {name}' } };
    expect(textProblems('One {name}', 'en', text)).toEqual([]);
    expect(parametersOf(text)).toEqual(['name']);
  });

  it('finds nothing wrong with any shipped text', () => {
    const catalog = readTextCatalog(path.resolve(import.meta.dirname, '../../../..'), 'project.inlang');
    const wrong = Object.entries(catalog).flatMap(([key, text]) =>
      Object.entries(text.shipped).flatMap(([locale, shipped]) =>
        textProblems(shipped, locale, text).map((problem) => ({ key, locale, ...problem }))
      )
    );
    expect(Object.keys(catalog).length).toBeGreaterThan(1000);
    expect(wrong).toEqual([]);
  });
});

it('tells the app of a text by its key', () => {
  expect(
    ['adminApp.a', 'contestantApp.a', 'accountAccess.signIn.a', 'ext.page.a', 'common.a', 'dynamic.a'].map(appOfText)
  ).toEqual(['admin', 'contestant', 'mail', 'extension', 'voter', 'voter']);
});
