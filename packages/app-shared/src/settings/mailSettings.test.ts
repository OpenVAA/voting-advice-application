import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { isMailSenderName, MailSenderNameSchema } from './mailSettings';

/** The display-name vectors. `95-per-project-settings.test.sql` checks the same names in Postgres, and `mailSenderNameRule.test.ts` of the Edge Functions holds the three copies of the rule equal. */
const ACCEPTED = ['Vaalikone 2027', 'Äänestäjä – VAA', 'a', 'a'.repeat(64), 'Vaali\u00a0kone', '\u200b'];
const REFUSED = [
  '',
  '   ',
  'a'.repeat(65),
  'a\r\nBcc: x@y',
  'a\nb',
  'a\tb',
  'a"b',
  '<x>',
  'a\\b',
  'a\u007fb',
  'a\u0085b',
  'a\u009bb',
  '\u00a0\u00a0',
  '\u3000',
  '\u2028',
  '\ufeff '
];

describe('the mail sender display name', () => {
  test.each(ACCEPTED)('accepts %j', (value) => {
    expect(isMailSenderName(value)).toBe(true);
    expect(MailSenderNameSchema.safeParse(value)).toEqual({ success: true, data: value });
  });

  test.each(REFUSED)('refuses %j', (value) => {
    expect(isMailSenderName(value)).toBe(false);
    expect(MailSenderNameSchema.safeParse(value).success).toBe(false);
  });

  test('counts characters, not UTF-16 units', () => {
    const name = '😀'.repeat(64);
    expect(isMailSenderName(name)).toBe(true);
    expect(isMailSenderName(name + '😀')).toBe(false);
  });

  test('has a JSON Schema that agrees with the check', () => {
    const { minLength, maxLength, pattern } = z.toJSONSchema(MailSenderNameSchema);
    function takes(name: string): boolean {
      return [...name].length >= minLength! && [...name].length <= maxLength! && new RegExp(pattern!, 'u').test(name);
    }
    expect(ACCEPTED.filter((name) => !takes(name))).toEqual([]);
    expect(REFUSED.filter(takes)).toEqual([]);
  });
});
