// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { isSvgDocument, sanitizeSvg } from './sanitizeSvg';

const BRANDING_ASSETS = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../packages/dev-seed/src/assets/branding'
);

const SVG = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';

/**
 * Each case's source and what must not reach the output. A case passes when the sanitiser refuses it or its output holds none of the payload.
 */
const MALICIOUS: ReadonlyArray<{ name: string; source: string; payload: ReadonlyArray<string> }> = [
  {
    name: 'a script element',
    source: `<svg ${SVG}><script>alert(1)</script><rect width="1" height="1"/></svg>`,
    payload: ['script', 'alert']
  },
  {
    name: 'an event handler on the root',
    source: `<svg ${SVG} onload="alert(1)"><rect width="1" height="1"/></svg>`,
    payload: ['onload', 'alert']
  },
  {
    name: 'an event handler on a shape',
    source: `<svg ${SVG}><rect width="1" height="1" onclick="alert(1)"/></svg>`,
    payload: ['onclick', 'alert']
  },
  {
    name: 'a foreignObject',
    source: `<svg ${SVG}><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject><rect width="1" height="1"/></svg>`,
    payload: ['foreignObject', 'div']
  },
  {
    name: 'a use of an external document',
    source: `<svg ${SVG}><use href="https://evil/x.svg#a"/><rect width="1" height="1"/></svg>`,
    payload: ['evil']
  },
  {
    name: 'an image from a data URL',
    source: `<svg ${SVG}><image href="data:image/png;base64,iVBORw0KGgo="/><rect width="1" height="1"/></svg>`,
    payload: ['data:']
  },
  {
    name: 'a javascript: link',
    source: `<svg ${SVG} ${XLINK}><a xlink:href="javascript:alert(1)"><rect width="1" height="1"/></a></svg>`,
    payload: ['javascript', 'alert']
  },
  {
    name: 'a style element importing a stylesheet',
    source: `<svg ${SVG}><style>@import url(https://x/a.css);</style><rect width="1" height="1"/></svg>`,
    payload: ['@import', 'https://x']
  },
  {
    name: 'a style attribute with an external url()',
    source: `<svg ${SVG}><rect width="1" height="1" style="fill:url(https://x/a.svg#p)"/></svg>`,
    payload: ['https://x']
  },
  {
    name: 'a presentation attribute with an external url()',
    source: `<svg ${SVG}><rect width="1" height="1" fill="url('https://x/a.svg#p')"/></svg>`,
    payload: ['https://x']
  },
  {
    name: 'a link to another site',
    source: `<svg ${SVG}><a href="https://evil/"><rect width="1" height="1"/></a></svg>`,
    payload: ['evil']
  },
  {
    name: 'an animation setting a javascript: href',
    source: `<svg ${SVG}><a><animate attributeName="href" to="javascript:alert(1)"/><rect width="1" height="1"/></a></svg>`,
    payload: ['javascript', 'alert']
  },
  {
    name: 'an internal entity declaration',
    source: `<!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;">]><svg ${SVG}><text>&b;</text><rect width="1" height="1"/></svg>`,
    payload: ['aaaaaaaaaa']
  }
];

describe('sanitizeSvg', () => {
  test.each(MALICIOUS)('$name is refused or cleaned of its payload', ({ source, payload }) => {
    const result = sanitizeSvg(source);
    if (result.type === 'unsafe') return;
    for (const fragment of payload) expect(result.svg).not.toContain(fragment);
    expect(isSvgDocument(result.svg)).toBe(true);
  });

  test('the corpus holds at least eight malicious cases', () => {
    expect(MALICIOUS.length).toBeGreaterThanOrEqual(8);
  });

  test('external references are refused, not silently kept', () => {
    expect(sanitizeSvg(MALICIOUS.find(({ name }) => name === 'a use of an external document')!.source)).toEqual({
      type: 'unsafe'
    });
    expect(
      sanitizeSvg(MALICIOUS.find(({ name }) => name === 'a style attribute with an external url()')!.source)
    ).toEqual({ type: 'unsafe' });
  });

  test('the dev-seed logo survives with its namespace, view box and shapes', () => {
    const result = sanitizeSvg(readFileSync(join(BRANDING_ASSETS, 'logo.svg'), 'utf8'));
    expect(result.type).toBe('ok');
    if (result.type !== 'ok') return;
    expect(result.svg.startsWith('<svg')).toBe(true);
    expect(result.svg).toContain(SVG);
    expect(result.svg).toContain('viewBox="0 0 240 64"');
    expect(result.svg).toContain('<rect');
    expect(result.svg).toContain('<path');
    expect(result.svg).toContain('E2E Brand');
  });

  test('a same-document gradient and use are kept, with their camel-cased names', () => {
    const result = sanitizeSvg(
      `<?xml version="1.0" encoding="UTF-8"?><svg ${SVG} ${XLINK} viewBox="0 0 10 10"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/></linearGradient><path id="p" d="M0 0h1v1z"/></defs><rect width="10" height="10" fill="url(#g)"/><use xlink:href="#p"/><use href="#p"/></svg>`
    );
    expect(result.type).toBe('ok');
    if (result.type !== 'ok') return;
    expect(result.svg).toContain('<linearGradient id="g" gradientUnits="userSpaceOnUse">');
    expect(result.svg).toContain('fill="url(#g)"');
    expect(result.svg).toContain('xlink:href="#p"');
    expect(result.svg).toContain(XLINK);
    expect(result.svg).not.toContain('<?xml');
  });

  test.each([
    ['plain text', 'not an svg'],
    ['an html root', '<html xmlns="http://www.w3.org/1999/xhtml"><body>hi</body></html>'],
    ['an svg without the svg namespace', '<svg><rect width="1" height="1"/></svg>'],
    ['malformed xml', `<svg ${SVG}><rect></svg>`],
    ['an empty svg', `<svg ${SVG}/>`],
    ['an svg left empty by sanitising', `<svg ${SVG}><script>alert(1)</script></svg>`],
    ['an empty string', '']
  ])('%s is refused', (_, source) => {
    expect(sanitizeSvg(source)).toEqual({ type: 'unsafe' });
  });
});

describe('isSvgDocument', () => {
  test('is true for an svg root in the svg namespace and false otherwise', () => {
    expect(isSvgDocument(`<svg ${SVG}><rect/></svg>`)).toBe(true);
    expect(isSvgDocument('<svg><rect/></svg>')).toBe(false);
    expect(isSvgDocument('<html xmlns="http://www.w3.org/1999/xhtml"/>')).toBe(false);
    expect(isSvgDocument('hello')).toBe(false);
  });
});
