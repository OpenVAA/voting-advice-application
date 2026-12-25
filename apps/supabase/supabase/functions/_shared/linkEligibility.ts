/**
 * How the database's answer to a link request is read: the address a link may go to, and which of the two mails it is.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. `account-access` reads the answers of `recovery_link_request` and `admin_recovery_link_request` with it and `contestant-admin` reads `admin_link_request`'s, so the two functions cannot disagree on what an eligible answer is.
 */

/** One of the two link mails: the recovery mail, which sets a password, or the sign-in mail. */
export type MailKind = 'recovery' | 'sign-in';

/** Whether a value names one of the two link mails. */
export function isMailKind(value: unknown): value is MailKind {
  return value === 'recovery' || value === 'sign-in';
}

/** What the database answers a link request it lets through: the address to mail, and which mail. */
export interface LinkEligibility {
  address: string;
  mail: MailKind;
}

/**
 * An eligibility answer as the two things it must be.
 *
 * @param address - The address the answer names, of any shape
 * @param mail - The kind of mail the answer names, of any shape
 * @returns The two when the address is a non-empty string and the mail is exactly `recovery` or `sign-in`, and null otherwise
 */
export function eligibility(address: unknown, mail: unknown): LinkEligibility | null {
  if (typeof address !== 'string' || address === '') return null;
  return isMailKind(mail) ? { address, mail } : null;
}

/**
 * Read the database's answer to a link request.
 *
 * @param answer - What `recovery_link_request`, `admin_recovery_link_request` or `admin_link_request` returned, of any shape
 * @returns The address and the kind of mail when the answer is an object whose `email` is a non-empty string and whose `mail` is exactly `recovery` or `sign-in`, and null for anything else
 */
export function readLinkEligibility(answer: unknown): LinkEligibility | null {
  if (typeof answer !== 'object' || answer === null) return null;
  const { email, mail } = answer as { email?: unknown; mail?: unknown };
  return eligibility(email, mail);
}
