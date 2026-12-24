/**
 * The shared CSV reader and writer: UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting on write; on read, any line end, the delimiter of the header row (`,` or `;`), and coded refusals of bytes that are not UTF-8 and of an unclosed quote.
 */

import { describe, expect, it } from 'vitest';
import { decodeUtf8Text, readCsv, writeCsv } from './csv';

const BOM = [0xef, 0xbb, 0xbf];

const ROWS: Array<Array<string>> = [
  ['id', 'current', 'corrected'],
  ['a', 'Hän sanoi "hei", ja lähti; sitten palasi.', ''],
  ['b', 'Rivi yksi\r\nrivi kaksi\nrivi kolme', 'Hej {name}, <strong>{email}</strong>'],
  ['c', 'åäö ÅÄÖ', '']
];

function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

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
  it('reads back what writeCsv wrote, with the comma as the delimiter', () => {
    expect(readCsv(writeCsv(ROWS))).toEqual({ success: true, rows: ROWS, delimiter: ',' });
  });

  it('reads a sheet saved with semicolons, detected from the header row', () => {
    const text = 'id;current;corrected\r\na;"x;y, z";\r\nb;"say ""hi""";Hej\r\n';
    expect(readCsv(encode(text))).toEqual({
      success: true,
      delimiter: ';',
      rows: [
        ['id', 'current', 'corrected'],
        ['a', 'x;y, z', ''],
        ['b', 'say "hi"', 'Hej']
      ]
    });
  });

  it('reads a UTF-8 tab-separated sheet, detected from the header row', () => {
    const text = 'id\tcurrent\tcorrected\r\na\t"x\ty, z";w\t\r\nb\tsay\tHej\r\n';
    expect(readCsv(encode(text))).toEqual({
      success: true,
      delimiter: '\t',
      rows: [
        ['id', 'current', 'corrected'],
        ['a', 'x\ty, z;w', ''],
        ['b', 'say', 'Hej']
      ]
    });
  });

  it('keeps the comma when a tab is only inside a quoted header field', () => {
    expect(readCsv(encode('"a\tb",c\r\n1,2\r\n'))).toEqual({
      success: true,
      delimiter: ',',
      rows: [
        ['a\tb', 'c'],
        ['1', '2']
      ]
    });
  });

  it('quotes a field holding a tab, so the written file stays unambiguous', () => {
    const text = new TextDecoder().decode(writeCsv([['a\tb', 'c']]).slice(3));
    expect(text).toBe('"a\tb",c\r\n');
    expect(readCsv(writeCsv([['a\tb', 'c']]))).toEqual({ success: true, delimiter: ',', rows: [['a\tb', 'c']] });
  });

  it('reads a sheet without a byte order mark and without a final line end', () => {
    expect(readCsv(encode('id,corrected\na,ä'))).toEqual({
      success: true,
      delimiter: ',',
      rows: [
        ['id', 'corrected'],
        ['a', 'ä']
      ]
    });
  });

  it('strips the byte order mark from the first field', () => {
    const result = readCsv(encode('﻿id,name\r\n1,x\r\n'));
    expect(result).toEqual({
      success: true,
      delimiter: ',',
      rows: [
        ['id', 'name'],
        ['1', 'x']
      ]
    });
  });

  it.each([
    ['CRLF', '\r\n'],
    ['LF', '\n'],
    ['a lone CR', '\r']
  ])('ends a record at %s', (_name, eol) => {
    expect(readCsv(encode(`a,b${eol}c,d${eol}`))).toEqual({
      success: true,
      delimiter: ',',
      rows: [
        ['a', 'b'],
        ['c', 'd']
      ]
    });
  });

  it('keeps a delimiter, a doubled quote and line ends inside a quoted field', () => {
    expect(readCsv(encode('a,b\r\n"x,y ""z""\r\nnext\rlast",e\r\n'))).toEqual({
      success: true,
      delimiter: ',',
      rows: [
        ['a', 'b'],
        ['x,y "z"\r\nnext\rlast', 'e']
      ]
    });
  });

  it('answers not_utf8 for bytes that are not UTF-8', () => {
    const latin1 = new Uint8Array([0x69, 0x64, 0x0a, 0xe4, 0x0a]);
    expect(readCsv(latin1)).toEqual({ success: false, code: 'not_utf8' });
  });

  it('answers unclosed_quote for a quoted field that is never closed', () => {
    expect(readCsv(encode('id,current\na,"open'))).toEqual({ success: false, code: 'unclosed_quote' });
  });
});

describe('decodeUtf8Text', () => {
  it('drops a leading byte order mark', () => {
    expect(decodeUtf8Text(new Uint8Array([...BOM, ...encode('{"a":1}')]))).toBe('{"a":1}');
  });

  it('answers undefined for bytes that are not UTF-8', () => {
    expect(decodeUtf8Text(new Uint8Array([0xe4, 0x0a]))).toBeUndefined();
  });
});
