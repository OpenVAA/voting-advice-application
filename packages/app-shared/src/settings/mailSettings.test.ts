import { describe, expect, test } from 'vitest';
import { isMailSenderName, MAIL_SENDER_NAME_MAX_LENGTH, MailSenderNameSchema } from './mailSettings';

/** The display-name vectors; the SQL readers' pgTAP uses the same list. */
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
  test('is at most 64 characters', () => {
    expect(MAIL_SENDER_NAME_MAX_LENGTH).toBe(64);
  });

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
});
