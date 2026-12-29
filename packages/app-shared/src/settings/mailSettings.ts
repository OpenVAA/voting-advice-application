import { z } from 'zod';

/** The longest mail sender display name, in characters. */
export const MAIL_SENDER_NAME_MAX_LENGTH = 64;

/** A control character, or one of the characters that would end or escape a display name in a From header. */
const UNSAFE_CHARACTER = /[\p{Cc}<>"\\]/u;

/** The rule of {@link isMailSenderName} on characters, as the JSON Schema of {@link MailSenderNameSchema} states it. */
const MAIL_SENDER_NAME_PATTERN = /^(?=\s*\S)[^\p{Cc}<>"\\]+$/u;

/**
 * Whether `value` is a display name that is safe in a From header: 1 to {@link MAIL_SENDER_NAME_MAX_LENGTH} characters (code points), no control character (so no CR, LF or tab), none of `<`, `>`, `"` and backslash, and not blank. The same rule is written in `public.account_access_mail_settings` and in the Edge Functions' `_shared/mailTemplates.ts`; `mailSenderNameRule.test.ts` beside the latter holds the three equal.
 * @param value - The display name to check.
 * @returns `true` when the name may be stored and sent.
 */
export function isMailSenderName(value: string): boolean {
  const length = [...value].length;
  return length >= 1 && length <= MAIL_SENDER_NAME_MAX_LENGTH && !UNSAFE_CHARACTER.test(value) && value.trim() !== '';
}

/** A mail sender display name, checked by {@link isMailSenderName}. */
export const MailSenderNameSchema = z
  .string()
  .refine(isMailSenderName, {
    message: 'A mail sender name is 1 to 64 characters with no control character, <, >, " or backslash, and not blank'
  })
  .meta({ minLength: 1, maxLength: MAIL_SENDER_NAME_MAX_LENGTH, pattern: MAIL_SENDER_NAME_PATTERN.source });
