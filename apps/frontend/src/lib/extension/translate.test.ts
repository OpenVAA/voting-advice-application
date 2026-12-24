import { beforeEach, describe, expect, test, vi } from 'vitest';
import { clearOverrides, setOverrides } from '#lib/i18n/overrides.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';

// Every name is reported present, so a key with no compiled message reads as `undefined`, as from the generated module.
vi.mock('#lib/paraglide/messages.js', () => {
  const messages: Record<string, (i?: Record<string, unknown>) => string> = {
    'ext.fixture.title': (i) => `Fixture ${i?.name}`,
    'common.hello': () => 'Hello'
  };
  return new Proxy(messages, { has: () => true });
});

const { t } = await import('./translate');
const { t: upstreamT } = await import('#lib/i18n/wrapper.ts');

describe("$extension's t", () => {
  beforeEach(() => {
    clearOverrides();
  });

  test('answers a compiled downstream message', () => {
    expect(t('ext.fixture.title', { name: 'A' })).toBe('Fixture A');
  });

  test('answers an override of a downstream key before the compiled message', () => {
    setOverrides('en', { 'ext.fixture.title': 'Overridden' });
    expect(t('ext.fixture.title')).toBe('Overridden');
  });

  test('answers a missing downstream key with the key', () => {
    expect(t('ext.fixture.missing')).toBe('ext.fixture.missing');
  });

  test("answers an upstream key as #lib/i18n's t does", () => {
    const key = 'common.hello' as TranslationKey;
    expect(t(key)).toBe(upstreamT(key));
    expect(t(key)).toBe('Hello');
  });
});
