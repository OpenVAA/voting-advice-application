/**
 * The result of fitting the parts of a mail into one `mailto:` link.
 */
export interface EmailUrlResult {
  /** The `mailto:` link. */
  href: string;
  /** Whether the message had to be cut to fit {@link EMAIL_URL_BUDGET}. */
  truncated: boolean;
}

/**
 * Construct a `mailto:` link that always fits {@link EMAIL_URL_BUDGET}. The message comes first, with its newlines and indentation kept, and is cut at a code point only when it does not fit; the context lines follow it only while they fit, so they are dropped before the message is cut; when the recipient and the subject alone exceed the budget, the subject is cut. Every loop is bounded by the length of its input.
 * @param options.subject - The subject of the mail.
 * @param options.to - The recipient. Characters that would end the address in the link are percent-encoded.
 * @param options.body - The message, put first in the mail's body.
 * @param options.context - Compact context lines appended after the message as `key: value`; an undefined value is skipped.
 * @returns The link and whether the message was cut.
 */
export function getEmailUrl({
  subject,
  to,
  body = '',
  context
}: {
  subject: string;
  to: string;
  body?: string;
  context?: Record<string, string | undefined>;
}): EmailUrlResult {
  const recipient = `mailto:${encodeRecipient(to)}?subject=`;
  const bodyParameter = '&body=';
  const contextLines = Object.entries(context ?? {})
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([key, value]) => `${key}: ${value}`);
  const hasBody = body !== '' || contextLines.length > 0;

  const subjectRoom = Math.max(0, EMAIL_URL_BUDGET - recipient.length - (hasBody ? bodyParameter.length : 0));
  const { encoded: encodedSubject } = fitEncoded(subject, subjectRoom);
  const start = `${recipient}${encodedSubject}`;
  if (!hasBody) return { href: start, truncated: false };

  let room = Math.max(0, EMAIL_URL_BUDGET - start.length - bodyParameter.length);
  const { encoded: encodedBody, cut } = fitEncoded(body, room);
  let href = `${start}${bodyParameter}${encodedBody}`;
  if (cut) return { href, truncated: true };
  room -= encodedBody.length;

  let separator = body === '' ? '' : '\n\n';
  for (const line of contextLines) {
    const encodedLine = encodeURIComponent(`${separator}${line}`);
    if (encodedLine.length > room) break;
    href += encodedLine;
    room -= encodedLine.length;
    separator = '\n';
  }
  return { href, truncated: false };
}

/**
 * Percent-encode every character of a mailto recipient but those an address is written with, so that a recipient can add no query parameter, second recipient or fragment to the link.
 * @param to - The recipient address.
 * @returns The address with `?`, `&`, `=`, `#`, `%`, `,`, `;`, whitespace and every other character outside letters, digits and `@._'+!$*~-` percent-encoded.
 */
function encodeRecipient(to: string): string {
  return to.replace(/[^A-Za-z0-9@._'+!$*~-]/gu, (character) => encodeURIComponent(character));
}

/**
 * The number of characters a whole mailto link may take. Mail clients and browsers refuse or cut longer links; see https://stackoverflow.com/questions/13317429/mailto-max-length-of-each-internet-browsers/33041454#33041454
 */
export const EMAIL_URL_BUDGET = 1900;

/**
 * The longest prefix of `text`, cut at a code point, whose encoded length is at most `room`.
 * @param text - The text to cut.
 * @param room - The encoded length the prefix may take.
 * @returns The encoded prefix and whether it is shorter than the text.
 */
function fitEncoded(text: string, room: number): { encoded: string; cut: boolean } {
  let encoded = '';
  for (const codePoint of text) {
    const next = encodeURIComponent(codePoint);
    if (encoded.length + next.length > room) return { encoded, cut: true };
    encoded += next;
  }
  return { encoded, cut: false };
}

/**
 * Whether a text looks like an email address: one `@`, a dot in the domain and no whitespace inside. Whitespace around the text is ignored. It catches obvious typos; the server decides.
 * @param text - The text to check.
 */
export function isEmailLike(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
}
