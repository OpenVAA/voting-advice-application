import { describe, expect, it } from 'vitest';
import { markdownLink, renderMarkdown } from './markdown';

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;
}

describe('renderMarkdown', () => {
  it('returns an empty string for missing input', () => {
    expect(renderMarkdown(undefined)).toBe('');
    expect(renderMarkdown('')).toBe('');
  });

  it('renders paragraphs, emphasis and lists', () => {
    const body = parse(renderMarkdown('para **b** _i_\n\n- a\n- b'));
    expect(body.querySelector('p > strong')?.textContent).toBe('b');
    expect(body.querySelector('p > em')?.textContent).toBe('i');
    expect(body.querySelectorAll('ul > li')).toHaveLength(2);
  });

  it.each([
    ['# Top', '<h2>Top</h2>'],
    ['## Sub', '<h3>Sub</h3>'],
    ['#### Deep', '<h4>Deep</h4>'],
    ['###### Deepest', '<h4>Deepest</h4>']
  ])('shifts the heading of %j down one level', (input, expected) => {
    expect(renderMarkdown(input).trim()).toBe(expected);
  });

  it('keeps inline markup inside a heading', () => {
    expect(renderMarkdown('# A **b**').trim()).toBe('<h2>A <strong>b</strong></h2>');
  });

  it('renders an image as its alt text', () => {
    const output = renderMarkdown('![alt text](https://e.org/i.png)');
    expect(output).not.toContain('<img');
    expect(parse(output).textContent?.trim()).toBe('alt text');
  });

  it('escapes the alt text of an image', () => {
    const output = renderMarkdown('![<b>x</b>](https://e.org/i.png)');
    expect(parse(output).querySelector('b')).toBeNull();
  });

  it('renders an absolute link with `rel` and a new tab', () => {
    const link = parse(renderMarkdown('[ok](https://example.org)')).querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.org');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('target')).toBe('_blank');
  });

  it('keeps allowed raw HTML', () => {
    expect(parse(renderMarkdown('Hi <strong>x</strong>')).querySelector('strong')?.textContent).toBe('x');
  });

  it.each([
    ['<script>alert(1)</script>', ''],
    ['<iframe src="https://e.org"></iframe>', ''],
    ['<p style="color:red">s</p>', '<p>s</p>']
  ])('limits the raw HTML %j to the allow-list', (input, expected) => {
    expect(renderMarkdown(input).trim()).toBe(expected);
  });

  it('keeps a raw link without its handler', () => {
    const link = parse(renderMarkdown('<a href="https://e.org" onclick="x()">a</a>')).querySelector('a');
    expect(link?.hasAttribute('onclick')).toBe(false);
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('target')).toBe('_blank');
  });

  // Injection payloads: raw HTML is sanitised, and only allow-listed tags and link schemes survive.
  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '[x](javascript:alert(1))',
    '[x](JaVaScRiPt:alert(1))',
    '[x](data:text/html,<script>alert(1)</script>)',
    '<a href="https://e.org" onclick="x()">a</a>',
    '<p style="color:red">s</p>',
    '<iframe src="https://e.org"></iframe>',
    '![alt](https://e.org/i.png)',
    '# H1',
    '[ok](https://example.org)',
    '[mail](mailto:a@b.c)',
    '**b** _i_',
    '- one\n- two',
    '[x](  javascript:alert(1))',
    '[x](java&#x73;cript:alert(1))',
    '[x](//evil.example/p)'
  ])('renders %j with nothing forbidden', (input) => {
    const output = renderMarkdown(input);
    for (const forbidden of ['<script', 'onerror', 'onclick', 'style=', '<img', '<iframe', '<h1'])
      expect(output).not.toContain(forbidden);
    for (const link of parse(output).querySelectorAll('a')) {
      expect(link.getAttribute('href') ?? '').not.toMatch(/^(?:javascript|data):|^\/\//i);
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });
});

describe('markdownLink', () => {
  it('writes a plain text and a plain path as a Markdown link', () => {
    expect(markdownLink('12 questions', '/en/questions')).toBe('[12 questions](/en/questions)');
  });

  it('escapes the text so it cannot break out of the link, and encodes the href', () => {
    const link = markdownLink('a]b[c\\', '/x y(z)');
    const anchors = parse(renderMarkdown(`see ${link}`)).querySelectorAll('a');
    expect(anchors).toHaveLength(1);
    expect(anchors[0].textContent).toBe('a]b[c\\');
    expect(anchors[0].getAttribute('href')).toBe('/x%20y%28z%29');
  });

  it('encodes angle brackets in the href', () => {
    const anchor = parse(renderMarkdown(markdownLink('x', '/a<b>c'))).querySelector('a');
    expect(anchor?.getAttribute('href')).toBe('/a%3Cb%3Ec');
  });
});
