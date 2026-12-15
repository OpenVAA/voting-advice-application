import punycode from 'punycode/punycode.js';
import { ucFirst } from '#lib/utils/text/ucFirst.ts';

/**
 * Two-label public and private suffixes under which the registrable label is the third-to-last one. The list is short on purpose: a host under an unlisted multi-part suffix yields that suffix's first part, so `example.gov.pl` gives `Gov`.
 */
const TWO_PART_SUFFIXES: ReadonlySet<string> = new Set([
  'ac.uk',
  'co.jp',
  'co.uk',
  'com.au',
  'com.br',
  'github.io',
  'gitlab.io',
  'netlify.app',
  'org.uk',
  'pages.dev',
  'vercel.app'
]);

const IPV4_HOST = /^\d+(\.\d+){3}$/;

/**
 * Returns a nice text to display for a link: the registrable label of its host in Unicode, with its first letter capitalised. The label is the second-to-last label of the host, or the third-to-last when the last two form one of a short list of two-part suffixes. `https://www.example.co.uk` gives `Example`, `https://user.github.io` gives `User` and `https://xn--mnchen-3ya.de` gives `München`. Trailing dots and one leading `www.` are ignored.
 * @param url - The link
 * @param maxLength - The maximum length of the text to display
 * @param defaultText - The text to display if the label is longer than `maxLength`. Without it, the label is cut to `maxLength` and ends with `…`.
 * @returns The text, or `undefined` if `url` is not a URL or its host has no registrable label (`localhost`, an IP address, a bare suffix or an empty label).
 */
export function getLinkText(url: string, maxLength = 30, defaultText?: string): string | undefined {
  try {
    const hostname = new URL(url).hostname;
    if (hostname.startsWith('[') || IPV4_HOST.test(hostname)) return undefined;
    const labels = hostname
      .replace(/\.+$/, '')
      .replace(/^www\./, '')
      .split('.');
    if (labels.length < 2) return undefined;
    const suffix = labels.slice(-2).join('.');
    const label = TWO_PART_SUFFIXES.has(suffix) ? labels.at(-3) : labels.at(-2);
    if (!label) return undefined;
    const text = punycode.toUnicode(label);
    if (text.length > maxLength) return defaultText ?? text.substring(0, maxLength) + '…';
    return ucFirst(text);
  } catch {
    return undefined;
  }
}
