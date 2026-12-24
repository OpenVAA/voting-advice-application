import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CATEGORY_EXTERNAL_ID_PATTERN,
  generateCategoryExternalId,
  generateQuestionExternalId,
  QUESTION_EXTERNAL_ID_PATTERN,
  randomId
} from './externalId';

/** The uuid pattern the interchange format refuses as a reference, in any letter case. */
const INTERCHANGE_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('generateCategoryExternalId', () => {
  const ids = Array.from({ length: 1000 }, () => generateCategoryExternalId());

  it('always matches the category external id pattern', () => {
    for (const id of ids) expect(id).toMatch(CATEGORY_EXTERNAL_ID_PATTERN);
  });

  it('never looks like a uuid', () => {
    for (const id of ids) expect(INTERCHANGE_UUID_PATTERN.test(id)).toBe(false);
  });

  it('is random', () => {
    expect(new Set(ids).size).toBeGreaterThan(1);
  });
});

describe('generateQuestionExternalId', () => {
  const ids = Array.from({ length: 1000 }, () => generateQuestionExternalId());

  it('always matches the question external id pattern', () => {
    for (const id of ids) expect(id).toMatch(QUESTION_EXTERNAL_ID_PATTERN);
  });

  it('never looks like a uuid', () => {
    for (const id of ids) expect(INTERCHANGE_UUID_PATTERN.test(id)).toBe(false);
  });

  it('is random', () => {
    expect(generateQuestionExternalId()).not.toBe(generateQuestionExternalId());
  });
});

describe('randomId', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('draws again for a byte at or above the largest multiple of 36', () => {
    const draws = [
      [252, 0, 255],
      [35, 253, 36]
    ];
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(
      <TArray extends ArrayBufferView | null>(array: TArray): TArray => {
        (array as unknown as Uint8Array).set(draws.shift() ?? []);
        return array;
      }
    );
    expect(randomId('x-', 3)).toBe('x-0z0');
  });
});
