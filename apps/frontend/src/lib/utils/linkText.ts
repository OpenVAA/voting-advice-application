import punycode from 'punycode/punycode.js';
import { getDomainWithoutSuffix } from 'tldts';
import { ucFirst } from '#lib/utils/text/ucFirst.ts';

// The public suffix list makes this module about 110 kB gzipped, so it is kept apart from `links.ts` and a component that shows a link text loads it with a dynamic `import()`.

/**
 * Returns a nice text to display for a link: the registrable label of its host, without the public suffix and in Unicode, with its first letter capitalised. `https://www.example.co.uk` gives `Example`, `https://user.github.io` gives `User` (a private suffix such as `github.io` counts as a suffix), and `https://xn--mnchen-3ya.de` gives `München`. A trailing dot in the host is ignored.
 * @param url - The link
 * @param maxLength - The maximum length of the text to display
 * @param defaultText - The text to display if the label is longer than `maxLength`. Without it, the label is cut to `maxLength` and ends with `…`.
 * @returns The text, or `undefined` if `url` is not a URL or its host has no registrable domain (`localhost`, an IP address or a bare public suffix).
 */
export function getLinkText(url: string, maxLength = 30, defaultText?: string): string | undefined {
  try {
    const hostname = new URL(url).hostname.replace(/\.+$/, '');
    const label = getDomainWithoutSuffix(hostname, { allowPrivateDomains: true });
    if (!label) return undefined;
    const text = punycode.toUnicode(label);
    if (text.length > maxLength) return defaultText ?? text.substring(0, maxLength) + '…';
    return ucFirst(text);
  } catch {
    return undefined;
  }
}
