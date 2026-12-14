import { describe, expect, it } from 'vitest';
import { getEmailUrl } from './email';

/**
 * The recipient part of a mailto link: everything between the scheme and the first `?`.
 * @param url - The mailto link.
 */
function recipientOf(url: string): string {
  return url.slice('mailto:'.length, url.indexOf('?'));
}

/**
 * The names of the query parameters of a mailto link.
 * @param url - The mailto link.
 */
function parameterNamesOf(url: string): Array<string> {
  return [...new URLSearchParams(url.slice(url.indexOf('?') + 1)).keys()];
}

describe('getEmailUrl', () => {
  it('places an ordinary address as it is', () => {
    const url = getEmailUrl({ subject: 'Hello', to: "o'brien+vaa_1@mail.example.org", includeMetadata: false });

    expect(recipientOf(url)).toBe("o'brien+vaa_1@mail.example.org");
    expect(parameterNamesOf(url)).toEqual(['subject', 'body']);
  });

  it.each([
    ['a bcc parameter', 'help@example.org?bcc=collector%40evil.example&x='],
    ['a cc parameter after an ampersand', 'help@example.org&cc=collector@evil.example'],
    ['a second recipient', 'help@example.org,collector@evil.example'],
    ['a fragment', 'help@example.org#bcc=collector@evil.example']
  ])('cannot be given %s through the recipient', (_label, to) => {
    const url = getEmailUrl({ subject: 'Hello', to, includeMetadata: false });

    expect(parameterNamesOf(url)).toEqual(['subject', 'body']);
    expect(url).not.toContain('#');
    expect(decodeURIComponent(recipientOf(url))).toBe(to);
    expect(recipientOf(url)).not.toMatch(/[?&,#]/);
  });
});
