import { describe, expect, test } from 'vitest';
import { getCustomDataBounds } from './customDataBounds';

describe('getCustomDataBounds', () => {
  test('reads min and max by default', () => {
    expect(getCustomDataBounds({ min: 0, max: 10, minSelections: 2 })).toEqual({ min: 0, max: 10 });
  });

  test('reads the given keys', () => {
    expect(getCustomDataBounds({ min: 0, maxSelections: 3 }, { min: 'minSelections', max: 'maxSelections' })).toEqual({
      max: 3
    });
  });

  test('reads only the upper bound when only its key is given', () => {
    expect(getCustomDataBounds({ min: 0, max: 10, maxlength: 80 }, { max: 'maxlength' })).toEqual({ max: 80 });
  });

  test('omits absent keys and drops values that are not numbers', () => {
    const bounds = getCustomDataBounds({ min: '1', max: null });
    expect(bounds).toEqual({});
    expect('min' in bounds).toBe(false);
    expect('max' in bounds).toBe(false);
  });

  test('returns no bounds for a value that is not a plain object', () => {
    expect(getCustomDataBounds(null)).toEqual({});
    expect(getCustomDataBounds(undefined)).toEqual({});
    expect(getCustomDataBounds([1, 2])).toEqual({});
  });
});
