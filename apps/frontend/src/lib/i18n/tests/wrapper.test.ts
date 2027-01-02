import { beforeEach, describe, expect, test, vi } from 'vitest';
import { clearOverrides } from '../overrides';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';

/**
 * Calls `t()` over messages shaped like compiled Paraglide messages, which read each input as `i?.name`, and checks that an omitted or nullish parameter renders as an empty string rather than the word `undefined`.
 */

vi.mock('#lib/paraglide/messages.js', () => ({
  'test.greeting': (i?: Record<string, unknown>, options?: { locale: string }) =>
    `${options?.locale === 'fi' ? 'Hei' : 'Hello'} ${i?.name}!`,
  'test.selector': (i?: Record<string, unknown>) => (i?.kind === 'a' ? 'A' : 'other')
}));

const { catalogMessageIn, catalogMessageInEach, t } = await import('../wrapper');

const GREETING = 'test.greeting' as TranslationKey;
const SELECTOR = 'test.selector' as TranslationKey;

describe('t() over a compiled message', () => {
  beforeEach(() => {
    clearOverrides();
  });

  test('renders an omitted parameter as an empty string', () => {
    expect(t(GREETING)).toBe('Hello !');
  });

  test('renders a given parameter', () => {
    expect(t(GREETING, { name: 'Aino' })).toBe('Hello Aino!');
  });

  test('renders a null parameter as an empty string', () => {
    expect(t(GREETING, { name: null })).toBe('Hello !');
  });

  test('reaches the catch-all variant of a selector with no parameters', () => {
    expect(t(SELECTOR)).toBe('other');
  });
});

describe('catalogMessageIn() over a compiled message', () => {
  test("renders the message of the language given, and the page's for one the catalog lacks", () => {
    expect(catalogMessageIn(GREETING, { name: 'Aino' }, 'fi')).toBe('Hei Aino!');
    expect(catalogMessageIn(GREETING, { name: 'Aino' }, 'xx')).toBe('Hello Aino!');
  });

  test('catalogMessageInEach() answers the message by language', () => {
    expect(catalogMessageInEach(GREETING, { name: 'Aino' }, ['en', 'fi'])).toEqual({
      en: 'Hello Aino!',
      fi: 'Hei Aino!'
    });
  });
});
