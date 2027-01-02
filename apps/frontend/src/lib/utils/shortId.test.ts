import { describe, expect, it } from 'vitest';
import { decodeShortId, encodeShortId, isShortId } from './shortId';

const ALPHABET = '123456789bcdfghjkmnpqrstvwxyz';

describe('short ids', () => {
  it('grows with the row number', () => {
    expect([1, 840, 841, 24388, 24389, 707280, 707281].map((n) => encodeShortId(n).length)).toEqual([
      3, 3, 4, 4, 5, 5, 6
    ]);
  });

  it('writes the numbers as private.short_id_encode does', () => {
    // The same numbers and texts as in `99ze-short-ids.test.sql`.
    expect([1, 2, 29, 30, 840, 841, 2500, 24389, 1000000].map(encodeShortId)).toEqual([
      '123',
      '135',
      '212',
      '224',
      'zzx',
      '2112',
      '3z7n',
      '21112',
      '2f12st'
    ]);
  });

  it('reads back every number, in one form only', () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 30000; n++) {
      const id = encodeShortId(n);
      if (decodeShortId(id) !== n) throw new Error(`${id} is not read as ${n}`);
      seen.add(id);
    }
    expect(seen.size).toBe(30000);
    expect(decodeShortId(encodeShortId(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('refuses every single mistyped character and every swap of neighbours', () => {
    const wrong: Array<string> = [];
    for (let n = 1; n <= 30000; n += 7) {
      const id = encodeShortId(n);
      for (let i = 0; i < id.length; i++) {
        for (const c of ALPHABET) {
          const typo = id.slice(0, i) + c + id.slice(i + 1);
          if (c !== id[i] && isShortId(typo)) wrong.push(typo);
        }
        const swapped = id.slice(0, i) + (id[i + 1] ?? '') + id[i] + id.slice(i + 2);
        if (swapped !== id && isShortId(swapped)) wrong.push(swapped);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('takes capitals, separators and the letters that look like 1', () => {
    expect(['212', '2L2', '2-I2', '2l2', ' 212 '].map(decodeShortId)).toEqual([29, 29, 29, 29, 29]);
    expect(decodeShortId('3Z7N')).toBe(2500);
  });

  it.each(['', '1', '12', 'a11', '111', '1112', 'results', 'candidates', 'sv', '11111111-1111-1111-1111-111111111111'])(
    'refuses %j',
    (typed) => expect(isShortId(typed)).toBe(false)
  );
});
