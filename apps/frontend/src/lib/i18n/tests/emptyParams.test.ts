import { describe, expect, test } from 'vitest';
import { withEmptyDefaults } from '../utils/emptyParams';

describe('withEmptyDefaults', () => {
  test('keeps falsy values that are given', () => {
    const params = withEmptyDefaults({ n: 0, s: '' });
    expect(params.n).toBe(0);
    expect(params.s).toBe('');
  });

  test('answers an empty string for a missing or nullish key', () => {
    const params = withEmptyDefaults({ gone: undefined, none: null });
    expect(params.missing).toBe('');
    expect(params.gone).toBe('');
    expect(params.none).toBe('');
  });

  test('answers an empty string when no params are given', () => {
    expect(withEmptyDefaults().name).toBe('');
  });

  test('passes symbol keys and then through, so the proxy is not thenable', () => {
    const params = withEmptyDefaults({});
    expect((params as Record<symbol, unknown>)[Symbol.iterator]).toBeUndefined();
    expect(params.then).toBeUndefined();
  });
});
