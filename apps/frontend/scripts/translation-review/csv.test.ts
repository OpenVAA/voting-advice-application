// @vitest-environment node
/**
 * The review sheet's CSV adapter: it reads back what it writes, and turns the shared reader's refusals into a {@link CannotDecideError} with the reviewer's message.
 */

import { describe, expect, it } from 'vitest';
import { CannotDecideError, readCsv, writeCsv } from './csv.ts';

const ROWS: Array<Array<string>> = [
  ['id', 'current', 'corrected'],
  ['a', 'Hän sanoi "hei", ja lähti; sitten palasi.', ''],
  ['b', 'Rivi yksi\r\nrivi kaksi\nrivi kolme', 'Hej {name}, <strong>{email}</strong>'],
  ['c', 'åäö ÅÄÖ', '']
];

describe('readCsv', () => {
  it('reads back what writeCsv wrote', () => {
    expect(readCsv(writeCsv(ROWS))).toEqual(ROWS);
  });

  it('refuses bytes that are not UTF-8 and tells the reviewer how to save the sheet', () => {
    const latin1 = new Uint8Array([0x69, 0x64, 0x0a, 0xe4, 0x0a]);
    expect(() => readCsv(latin1)).toThrow(CannotDecideError);
    expect(() => readCsv(latin1)).toThrow(/CSV UTF-8/);
  });

  it('refuses a quoted field that is never closed', () => {
    const open = new TextEncoder().encode('id,current\na,"open');
    expect(() => readCsv(open)).toThrow(CannotDecideError);
    expect(() => readCsv(open)).toThrow('The sheet ends inside a quoted field: a closing quote is missing.');
  });
});
