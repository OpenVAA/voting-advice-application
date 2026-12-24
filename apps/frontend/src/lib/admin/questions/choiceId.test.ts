import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHOICE_ID_PATTERN, newChoiceId } from './choiceId';

describe('newChoiceId', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('always matches the choice id pattern', () => {
    for (let i = 0; i < 1000; i++) expect(newChoiceId([])).toMatch(CHOICE_ID_PATTERN);
  });

  it('is random', () => {
    const ids = new Set(Array.from({ length: 100 }, () => newChoiceId([])));
    expect(ids.size).toBeGreaterThan(1);
  });

  it('draws again when the id is already taken', () => {
    const real = crypto.getRandomValues.bind(crypto);
    const spy = vi.spyOn(crypto, 'getRandomValues');
    spy.mockImplementationOnce(<TArray extends ArrayBufferView | null>(array: TArray): TArray => {
      if (array instanceof Uint8Array) array.fill(0);
      return array;
    });
    spy.mockImplementation(real);
    const id = newChoiceId(['choice-000000', 1]);
    expect(id).not.toBe('choice-000000');
    expect(id).toMatch(CHOICE_ID_PATTERN);
    expect(spy.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
