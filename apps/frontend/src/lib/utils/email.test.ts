import { afterEach, describe, expect, it } from 'vitest';
import { EMAIL_URL_BUDGET, getEmailUrl, isEmailLike } from './email';

const TO = 'support@example.org';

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

/**
 * The decoded value of one parameter of a mailto link, read without `URLSearchParams`, which would turn a `+` into a space.
 * @param url - The mailto link.
 * @param name - The parameter's name.
 */
function parameterOf(url: string, name: string): string | undefined {
  const query = url.slice(url.indexOf('?') + 1);
  for (const part of query.split('&')) {
    const [key, value = ''] = part.split('=');
    if (key === name) return decodeURIComponent(value);
  }
  return undefined;
}

/**
 * The length of the href holding the subject and the recipient and an empty body parameter.
 * @param subject - The subject.
 */
function frameLength(subject: string): number {
  return `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=`.length;
}

describe('getEmailUrl', () => {
  const originalPath = window.location.pathname;

  afterEach(() => {
    window.history.replaceState(null, '', originalPath);
  });

  it('returns for a page whose address is 3,000 characters long, and carries no part of it', () => {
    const longPath = `/${'p'.repeat(2999)}`;
    window.history.replaceState(null, '', longPath);
    expect(window.location.href.length).toBeGreaterThan(3000);

    const { href, truncated } = getEmailUrl({ subject: 'Support request', to: TO });

    expect(href.length).toBeLessThanOrEqual(EMAIL_URL_BUDGET);
    expect(truncated).toBe(false);
    expect(href).not.toContain('URL');
    expect(href).not.toContain('ppppp');
  });

  it('cuts a long ASCII message to a prefix of it and says so', () => {
    const body = 'abcdefghij'.repeat(300);

    const { href, truncated } = getEmailUrl({ subject: 'S', to: TO, body });

    expect(href.length).toBeLessThanOrEqual(EMAIL_URL_BUDGET);
    expect(truncated).toBe(true);
    const decoded = parameterOf(href, 'body')!;
    expect(decoded.length).toBeGreaterThan(0);
    expect(body.startsWith(decoded)).toBe(true);
  });

  it.each([
    ['letters with diacritics', 'ä'.repeat(3000)],
    ['emoji', '😀👍🏽'.repeat(1000)]
  ])('cuts a long message of %s at a code point', (_label, body) => {
    const { href, truncated } = getEmailUrl({ subject: 'S', to: TO, body });

    expect(href.length).toBeLessThanOrEqual(EMAIL_URL_BUDGET);
    expect(truncated).toBe(true);
    const decoded = parameterOf(href, 'body')!;
    expect(decoded).not.toContain('\uFFFD');
    expect(body.startsWith(decoded)).toBe(true);
    expect(decoded.length).toBeGreaterThan(0);
  });

  it('keeps a message that fits the budget exactly, and cuts one character more', () => {
    const room = EMAIL_URL_BUDGET - frameLength('S');
    const fits = getEmailUrl({ subject: 'S', to: TO, body: 'a'.repeat(room) });
    expect(fits.href.length).toBe(EMAIL_URL_BUDGET);
    expect(fits.truncated).toBe(false);

    const over = getEmailUrl({ subject: 'S', to: TO, body: 'a'.repeat(room + 1) });
    expect(over.href.length).toBe(EMAIL_URL_BUDGET);
    expect(over.truncated).toBe(true);
  });

  it('keeps newlines and indentation', () => {
    const { href, truncated } = getEmailUrl({ subject: 'S', to: TO, body: 'a\n\n  b' });

    expect(truncated).toBe(false);
    expect(parameterOf(href, 'body')).toBe('a\n\n  b');
  });

  it('appends the context after the message when it fits', () => {
    const { href, truncated } = getEmailUrl({
      subject: 'S',
      to: TO,
      body: 'Hello',
      context: { app: 'voter', route_id: '/(voters)/results', locale: undefined }
    });

    expect(truncated).toBe(false);
    expect(parameterOf(href, 'body')).toBe('Hello\n\napp: voter\nroute_id: /(voters)/results');
  });

  it('drops the context before it cuts the message', () => {
    const room = EMAIL_URL_BUDGET - frameLength('S');
    const body = 'a'.repeat(room - 5);

    const { href, truncated } = getEmailUrl({
      subject: 'S',
      to: TO,
      body,
      context: { app: 'voter', route_id: '/(voters)/results' }
    });

    expect(truncated).toBe(false);
    expect(parameterOf(href, 'body')).toBe(body);
  });

  it('cuts a subject of 3,000 characters with an empty message to the budget', () => {
    const { href } = getEmailUrl({ subject: 's'.repeat(3000), to: TO });

    expect(href.length).toBeLessThanOrEqual(EMAIL_URL_BUDGET);
    expect(recipientOf(href)).toBe(TO);
    expect(parameterOf(href, 'subject')!.length).toBeGreaterThan(0);
  });

  it('places an ordinary address as it is', () => {
    const { href } = getEmailUrl({ subject: 'Hello', to: "o'brien+vaa_1@mail.example.org", body: 'Hi' });

    expect(recipientOf(href)).toBe("o'brien+vaa_1@mail.example.org");
    expect(parameterNamesOf(href)).toEqual(['subject', 'body']);
  });

  it.each([
    ['a bcc parameter', 'help@example.org?bcc=collector%40evil.example&x='],
    ['a cc parameter after an ampersand', 'help@example.org&cc=collector@evil.example'],
    ['a second recipient', 'help@example.org,collector@evil.example'],
    ['a fragment', 'help@example.org#bcc=collector@evil.example']
  ])('cannot be given %s through the recipient', (_label, to) => {
    const { href } = getEmailUrl({ subject: 'Hello', to, body: 'Hi' });

    expect(parameterNamesOf(href)).toEqual(['subject', 'body']);
    expect(href).not.toContain('#');
    expect(decodeURIComponent(recipientOf(href))).toBe(to);
    expect(recipientOf(href)).not.toMatch(/[?&,#]/);
  });
});

describe('isEmailLike', () => {
  it.each(['anna@example.org', ' anna@example.org ', 'a+b@mail.example.org'])('accepts %j', (text) => {
    expect(isEmailLike(text)).toBe(true);
  });

  it.each(['', 'anna', 'anna@example', '@example.org', 'an na@example.org', 'a@b@example.org'])(
    'refuses %j',
    (text) => {
      expect(isEmailLike(text)).toBe(false);
    }
  );
});
