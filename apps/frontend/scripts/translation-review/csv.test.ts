// @vitest-environment node
/**
 * The review sheet's CSV form: UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting on write; on read, the delimiter a spreadsheet saved with (`,` or `;`), and a refusal of any byte sequence that is not UTF-8.
 */

import { describe, expect, it } from 'vitest';
import { readCsv, writeCsv } from './csv.ts';

const BOM = [0xef, 0xbb, 0xbf];

const ROWS: Array<Array<string>> = [
  ['id', 'current', 'corrected'],
  ['a', 'Hän sanoi "hei", ja lähti; sitten palasi.', ''],
  ['b', 'Rivi yksi\r\nrivi kaksi\nrivi kolme', 'Hej {name}, <strong>{email}</strong>'],
  ['c', 'åäö ÅÄÖ', '']
];

describe('writeCsv', () => {
  it('starts with the byte order mark, ends each record with CRLF and quotes only the fields that need it', () => {
    const bytes = writeCsv([
      ['plain', 'with "quote"', 'a,b', 'a;b', 'line\nbreak'],
      ['x', '', 'y', 'z', 'w']
    ]);
    expect([...bytes.slice(0, 3)]).toEqual(BOM);
    const text = new TextDecoder().decode(bytes.slice(3));
    expect(text).toBe('plain,"with ""quote""","a,b","a;b","line\nbreak"\r\nx,,y,z,w\r\n');
  });
});

describe('readCsv', () => {
  it('reads back what writeCsv wrote', () => {
    expect(readCsv(writeCsv(ROWS))).toEqual(ROWS);
  });

  it('reads a sheet saved with semicolons, detected from the header row', () => {
    const text = 'id;current;corrected\r\na;"x;y, z";\r\nb;"say ""hi""";Hej\r\n';
    expect(readCsv(new TextEncoder().encode(text))).toEqual([
      ['id', 'current', 'corrected'],
      ['a', 'x;y, z', ''],
      ['b', 'say "hi"', 'Hej']
    ]);
  });

  it('reads a sheet without a byte order mark and without a final line end', () => {
    expect(readCsv(new TextEncoder().encode('id,corrected\na,ä'))).toEqual([
      ['id', 'corrected'],
      ['a', 'ä']
    ]);
  });

  it('refuses bytes that are not UTF-8 and tells the reviewer how to save the sheet', () => {
    const latin1 = new Uint8Array([0x69, 0x64, 0x0a, 0xe4, 0x0a]);
    expect(() => readCsv(latin1)).toThrow(/CSV UTF-8/);
  });

  it('refuses a quoted field that is never closed', () => {
    expect(() => readCsv(new TextEncoder().encode('id,current\na,"open'))).toThrow(/quote/);
  });
});
