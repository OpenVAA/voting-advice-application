/**
 * `jsonFieldOf`: a JSON form field is answered parsed, or null when it is missing, malformed, refused by the schema or longer than the limit.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { jsonFieldOf } from './formFields';

const Schema = z.array(z.number());

describe('jsonFieldOf', () => {
  it('answers the parsed value the schema accepts', () => {
    expect(jsonFieldOf('[1,2]', Schema)).toEqual([1, 2]);
  });

  it.each([
    ['a missing field', null],
    ['a file', new File(['[1]'], 'a.json')],
    ['text that is not JSON', '[1'],
    ['a value the schema refuses', '["1"]']
  ])('answers null for %s', (_case, value) => {
    expect(jsonFieldOf(value, Schema)).toBeNull();
  });

  it('accepts a text of exactly the longest length and answers null for a longer one', () => {
    expect(jsonFieldOf('[1,2]', Schema, 5)).toEqual([1, 2]);
    expect(jsonFieldOf('[1,2]', Schema, 4)).toBeNull();
  });
});
