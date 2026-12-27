/**
 * The cells of a table: a list of texts written as people write one, and read back.
 */

import { describe, expect, it } from 'vitest';
import { decodeTextList, encodeTextList } from './columns';

describe('text lists', () => {
  it.each([[['a', 'b']], [['a,b', 'c']], [['=1']], [['[x']], [[' a']], [[]]])('round-trips %j', (values) => {
    expect(decodeTextList(encodeTextList(values))).toEqual(values);
  });

  it('refuses a cell that starts as JSON and is not a list', () => {
    expect(decodeTextList('["a"')).toBeUndefined();
    expect(decodeTextList('{"a":1}')).toBeUndefined();
  });
});
