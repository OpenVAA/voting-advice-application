import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IntlMessageFormat } from 'intl-messageformat';
import { describe, expect, it } from 'vitest';
import { icuTemplateOf } from './icuTemplate';
import { readTextCatalog } from './textCatalog';

function format(template: string, params: Record<string, unknown> = {}, locale = 'en'): string {
  return String(new IntlMessageFormat(template, locale, undefined, { ignoreTag: true }).format(params as never));
}

function variant(match: Record<string, string>, selectors: Array<string>, declarations: Array<string> = []) {
  return [{ declarations: [...selectors.map((name) => `input ${name}`), ...declarations], selectors, match }];
}

describe('icuTemplateOf', () => {
  it('keeps a text and its placeholders', () => {
    expect(icuTemplateOf('Hello {name}, it’s <b>#1</b>')).toBe('Hello {name}, it’s <b>#1</b>');
  });

  it('doubles an apostrophe that would quote what follows it', () => {
    const template = icuTemplateOf("L'{app} d'accord, l'<b>un</b>");
    expect(template).toBe("L''{app} d'accord, l''<b>un</b>");
    expect(format(template, { app: 'élection' })).toBe("L'élection d'accord, l'<b>un</b>");
  });

  it('quotes a brace the catalogue escapes', () => {
    expect(format(icuTemplateOf('Write \\{name\\} or C:\\\\'))).toBe('Write {name} or C:\\');
  });

  it('writes a choice by number as a plural, a literal # quoted', () => {
    const template = icuTemplateOf(
      variant({ 'count=0': 'None', 'count=1': 'Only #1', 'count=*': '{count} of them' }, ['count'])
    );
    expect(template).toBe("{count, plural, =0 {None} =1 {Only '#'1} other {{count} of them}}");
    expect([0, 1, 1200].map((count) => format(template, { count }))).toEqual(['None', 'Only #1', '1200 of them']);
  });

  it('writes a choice by word as a select, whose last word is the last resort', () => {
    const template = icuTemplateOf(variant({ 'kind=category': 'A category', 'kind=question': 'A question' }, ['kind']));
    expect(template).toBe('{kind, select, category {A category} other {A question}}');
  });

  it('nests the choices of several selectors, the first matching variant first', () => {
    const template = icuTemplateOf(
      variant({ 'a=1, b=1': 'one one', 'a=*, b=1': '{a} one', 'a=1, b=*': 'one {b}', 'a=*, b=*': '{a} {b}' }, [
        'a',
        'b'
      ])
    );
    const texts = [
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2]
    ].map(([a, b]) => format(template, { a, b }));
    expect(texts).toEqual(['one one', '2 one', 'one 2', '2 2']);
  });

  it('writes a date local as a date with the same fields', () => {
    const template = icuTemplateOf(
      variant(
        { 'on=*': 'On {on}.' },
        [],
        ['input day', 'local on = day: datetime year=numeric month=2-digit day=numeric']
      )
    );
    expect(template).toBe('On {day, date, ::yMMd}.');
    const day = new Date(2027, 3, 5);
    for (const locale of ['en', 'fi', 'sv'])
      expect(format(template, { day }, locale)).toBe(
        `On ${new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: 'numeric' }).format(day)}.`
      );
  });

  it('refuses a form it cannot write', () => {
    expect(() => icuTemplateOf(variant({ 'n=*': 'x' }, ['n'], ['local n = m: number']))).toThrow('no ICU form');
  });
});

describe('readTextCatalog', () => {
  const catalog = readTextCatalog(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
    './project.inlang'
  );

  it('holds every message in every locale as a message that parses', () => {
    expect(Object.keys(catalog).length).toBeGreaterThan(2000);
    for (const [key, { shipped, plain }] of Object.entries(catalog)) {
      expect(Object.keys(shipped).length, key).toBe(7);
      if (!plain)
        for (const [locale, text] of Object.entries(shipped))
          expect(
            () => new IntlMessageFormat(text, locale, undefined, { ignoreTag: true }),
            `${key} ${locale}`
          ).not.toThrow();
    }
  });

  it('holds the sentences of the account mails, with what a mail takes', () => {
    expect(catalog['accountAccess.signIn.subject']).toMatchObject({ plain: true, maxLength: 200, singleLine: true });
    expect(catalog['dynamic.appName']).toMatchObject({ maxLength: 100, singleLine: true });
  });
});
