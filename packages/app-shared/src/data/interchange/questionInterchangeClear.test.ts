/**
 * The clear token and the table form's bijective cell escape.
 */

import { describe, expect, it } from 'vitest';
import {
  isClearToken,
  isNearClearToken,
  neutraliseCell,
  QUESTION_INTERCHANGE_CLEAR_TOKEN,
  restoreCell
} from './questionInterchangeClear';
import { INTERCHANGE_ERROR_CODES } from './questionInterchangeErrors';

describe('isClearToken', () => {
  it('accepts exactly the token', () => {
    expect(QUESTION_INTERCHANGE_CLEAR_TOKEN).toBe('#CLEAR');
    expect(isClearToken('#CLEAR')).toBe(true);
  });

  it.each(['#clear', ' #CLEAR', '#CLEAR ', "'#CLEAR", '', 'CLEAR'])('refuses %j', (value) => {
    expect(isClearToken(value)).toBe(false);
  });

  it('refuses a value that is not a string', () => {
    expect(isClearToken(undefined)).toBe(false);
    expect(isClearToken(null)).toBe(false);
    expect(isClearToken(['#CLEAR'])).toBe(false);
  });
});

describe('isNearClearToken', () => {
  it.each(['#clear', ' #CLEAR', '#CLEAR ', '#Clear'])('answers true for the near miss %j', (value) => {
    expect(isNearClearToken(value)).toBe(true);
  });

  it.each(['#CLEAR', '#CLEARLY', 'clear', ''])('answers false for %j', (value) => {
    expect(isNearClearToken(value)).toBe(false);
  });
});

describe('neutraliseCell and restoreCell', () => {
  const TEXTS = [
    '=1+1',
    '+3',
    '-2',
    '@SUM(A1)',
    '\tx',
    '\rx',
    "'=x",
    "''=x",
    '#CLEAR',
    "'#CLEAR",
    'plain',
    "'plain",
    '',
    '-'
  ];

  it.each(TEXTS)('restores %j after neutralising it', (text) => {
    expect(restoreCell(neutraliseCell(text))).toBe(text);
  });

  it('prefixes one apostrophe to a formula trigger or the token, and nothing else', () => {
    expect(neutraliseCell('=1')).toBe("'=1");
    expect(neutraliseCell("'=1")).toBe("''=1");
    expect(neutraliseCell('#CLEAR')).toBe("'#CLEAR");
    expect(neutraliseCell("'plain")).toBe("'plain");
    expect(neutraliseCell('plain')).toBe('plain');
    expect(neutraliseCell('#CLEARLY')).toBe('#CLEARLY');
  });

  it('never yields a cell that starts with a trigger character', () => {
    for (const text of TEXTS) expect(neutraliseCell(text)).not.toMatch(/^[=+\-@\t\r]/);
  });
});

describe('the import codes', () => {
  it.each(['conflicting_value', 'unknown_choice_id', 'clear_required', 'clear_not_allowed', 'near_clear_token'])(
    'includes %s',
    (code) => {
      expect(INTERCHANGE_ERROR_CODES).toContain(code);
    }
  );
});
