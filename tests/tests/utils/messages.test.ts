import { staticSettings } from '@openvaa/app-shared';
import { describe, expect, test } from 'vitest';
import { catalogueLocales, fillMessage, messageOf, messagesOf, pluralMessageOf, selectedMessageOf } from './messages';

describe('messagesOf', () => {
  test('returns the namespace under the file’s single top-level key', () => {
    expect(messagesOf('common')).toHaveProperty('login');
  });

  test('returns the same object on a second read', () => {
    expect(messagesOf('common')).toBe(messagesOf('common'));
  });

  test('reads the file of the given locale', () => {
    expect(messagesOf('common', 'fi')).not.toBe(messagesOf('common'));
  });

  test('throws for a file the catalogue does not hold', () => {
    expect(() => messagesOf('noSuchFile')).toThrow();
  });
});

describe('messageOf', () => {
  test('returns a top-level message of the namespace', () => {
    expect(messageOf('common', 'login')).toBe((messagesOf('common') as Record<string, string>).login);
  });

  test('walks a dotted key into nested groups', () => {
    const privacy = messagesOf('privacy') as { usageData: { title: string } };
    expect(messageOf('privacy', 'usageData.title')).toBe(privacy.usageData.title);
  });

  test('throws for a key that holds no message', () => {
    expect(() => messageOf('common', 'noSuchKey')).toThrow(/noSuchKey/);
    expect(() => messageOf('privacy', 'usageData')).toThrow(/usageData/);
  });
});

describe('fillMessage', () => {
  test('fills every placeholder by its name', () => {
    expect(fillMessage('{a} and {b} and {a}', { a: 1, b: 'two' })).toBe('1 and two and 1');
  });

  test('throws for a placeholder left without a value', () => {
    expect(() => fillMessage('{a} and {b}', { a: 1 })).toThrow(/\{b\}/);
  });
});

describe('pluralMessageOf', () => {
  type Plural = Array<{ match: Record<string, string> }>;
  const pendingTasks = messagesOf('adminApp.pendingTasks') as {
    bulk: { selected: Plural };
    group: { candidates: Plural };
  };
  const selected = pendingTasks.bulk.selected[0].match;

  test('answers the variant written for exactly the count', () => {
    expect(pluralMessageOf('adminApp.pendingTasks', 'bulk.selected', 1)).toBe(selected['count=1']);
  });

  test('answers the general variant, filled, for any other count', () => {
    expect(pluralMessageOf('adminApp.pendingTasks', 'bulk.selected', 2)).toBe(
      selected['count=*'].replace('{count}', '2')
    );
  });

  test('fills the other placeholders too', () => {
    const general = pendingTasks.group.candidates[0].match['count=*'];
    expect(pluralMessageOf('adminApp.pendingTasks', 'group.candidates', 2, { name: 'P', election: 'E' })).toBe(
      general.replace('{name}', 'P').replace('{election}', 'E').replace('{count}', '2')
    );
  });

  test('throws for a key that holds no count-varying message', () => {
    expect(() => pluralMessageOf('adminApp.pendingTasks', 'outcomes.done', 1)).toThrow(/outcomes\.done/);
  });
});

describe('selectedMessageOf', () => {
  type Selected = Array<{ match: Record<string, string> }>;
  const total = (messagesOf('adminApp.questions') as { list: { total: Selected } }).list.total[0].match;

  test('answers the first variant every condition of which names the input or `*`, filled', () => {
    expect(selectedMessageOf('adminApp.questions', 'list.total', { count: 1, categories: 1 })).toBe(
      total['count=1, categories=1']
    );
    expect(selectedMessageOf('adminApp.questions', 'list.total', { count: 3, categories: 2 })).toBe(
      fillMessage(total['count=*, categories=*'], { count: 3, categories: 2 })
    );
  });

  test('throws for a key that holds no varying message', () => {
    expect(() => selectedMessageOf('common', 'login', {})).toThrow(/login/);
  });
});

describe('catalogueLocales', () => {
  test('answers a sorted list holding every supported locale', () => {
    const locales = catalogueLocales();
    expect([...locales].sort()).toEqual(locales);
    for (const { code } of staticSettings.supportedLocales) expect(locales).toContain(code);
  });
});
