import { describe, expect, it } from 'vitest';
import { decodeShortId, encodeShortId, isShortId } from './shortId';

const ALPHABET = '123456789bcdfghjkmnpqrstvwxyz';

describe('short ids', () => {
  it('grows with the row number', () => {
    expect(encodeShortId(1)).toHaveLength(3);
    expect(encodeShortId(841 - 1)).toHaveLength(3);
    expect(encodeShortId(841)).toHaveLength(4);
    expect(encodeShortId(24389)).toHaveLength(5);
  });

  it('writes the numbers as the database does', () => {
    // The values `private.short_id_encode` gives; see the spike's SQL.
    expect([1, 2, 29, 30, 840, 841, 2500, 24389, 1000000].map(encodeShortId)).toEqual(SQL_VECTORS);
  });

  it('reads back every number, in one form only', () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 30000; n++) {
      const id = encodeShortId(n);
      expect(decodeShortId(id)).toBe(n);
      seen.add(id);
    }
    expect(seen.size).toBe(30000);
  });

  it('refuses every single mistyped character and every swap of neighbours', () => {
    let wrong = 0;
    for (let n = 1; n <= 30000; n += 7) {
      const id = encodeShortId(n);
      for (let i = 0; i < id.length; i++) {
        for (const c of ALPHABET) if (c !== id[i] && isShortId(id.slice(0, i) + c + id.slice(i + 1))) wrong++;
        if (i + 1 < id.length && id[i] !== id[i + 1])
          if (isShortId(id.slice(0, i) + id[i + 1] + id[i] + id.slice(i + 2))) wrong++;
      }
    }
    expect(wrong).toBe(0);
  });

  it('takes capitals, separators and the letters that look like 1', () => {
    const id = encodeShortId(29);
    expect(id).toContain('1');
    expect(decodeShortId(id.toUpperCase().replace('1', 'l'))).toBe(29);
    expect(decodeShortId(`${id.slice(0, 2)}-${id.slice(2)}`)).toBe(29);
    expect(decodeShortId('a11')).toBeUndefined();
    expect(decodeShortId('')).toBeUndefined();
  });
});

const SQL_VECTORS = ['123', '135', '212', '224', 'zzx', '2112', '3z7n', '21112', '2f12st'];
