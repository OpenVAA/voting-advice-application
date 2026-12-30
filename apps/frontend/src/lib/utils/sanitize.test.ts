import { describe, expect, it } from 'vitest';
import { sanitizeAnswerHtml, sanitizeContentHtml, sanitizeHtml } from './sanitize';

describe('sanitizeHtml', () => {
  it('returns an empty string for missing input', () => {
    expect(sanitizeHtml(undefined)).toBe('');
    expect(sanitizeHtml('')).toBe('');
  });

  it('keeps ordinary formatting markup', () => {
    const html = '<p>Hello <strong>bold</strong> and <a href="https://example.org/">a link</a></p>';
    expect(sanitizeHtml(html)).toBe(html);
  });

  it('removes script elements', () => {
    expect(sanitizeHtml('<p>ok</p><script>alert(1)</script>')).toBe('<p>ok</p>');
  });

  it('removes inline event handlers', () => {
    const result = sanitizeHtml('<img src="x" onerror="alert(1)">');
    expect(result).not.toContain('onerror');
    expect(result).not.toContain('alert');
  });

  it('removes javascript: URLs', () => {
    const result = sanitizeHtml('<a href="javascript:alert(1)">click</a>');
    expect(result).not.toContain('javascript:');
    expect(result).toContain('click');
  });

  it('drops SVG and MathML under the html-only profile', () => {
    const result = sanitizeHtml('<svg><circle r="1"></circle></svg><math><mi>x</mi></math><p>kept</p>');
    expect(result).not.toContain('<svg');
    expect(result).not.toContain('<math');
    expect(result).toContain('<p>kept</p>');
  });
});

describe('sanitizeContentHtml', () => {
  const FORBIDDEN = ['<script', 'onerror', 'onclick', 'javascript:', 'data:', 'style=', '<img', '<iframe', '<h1'];

  it('returns an empty string for missing input', () => {
    expect(sanitizeContentHtml(undefined)).toBe('');
    expect(sanitizeContentHtml('')).toBe('');
  });

  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="data:text/html,x">x</a>',
    '<a href="https://e.org" onclick="x()">a</a>',
    '<p style="color:red">s</p>',
    '<iframe src="https://e.org"></iframe>',
    '<h1>t</h1>'
  ])('leaves nothing forbidden in %s', (input) => {
    const output = sanitizeContentHtml(input);
    for (const forbidden of FORBIDDEN) expect(output).not.toContain(forbidden);
  });

  it('keeps the text of a dropped `h1`', () => {
    expect(sanitizeContentHtml('<h1>t</h1>')).toBe('t');
  });

  it('keeps the allowed elements', () => {
    const html =
      '<h2>a</h2><h3>b</h3><h4>c</h4><p><strong>s</strong> <em>e</em> <b>b</b> <i>i</i><br></p><ul><li>u</li></ul><ol><li>o</li></ol><blockquote>q</blockquote>';
    expect(sanitizeContentHtml(html)).toBe(html);
  });

  it('keeps the `lang` of a phrase in another language', () => {
    const html = '<p>a <em lang="sv">b</em></p>';
    expect(sanitizeContentHtml(html)).toBe(html);
  });

  it('forces `rel` and a new tab on an absolute link', () => {
    const link = new DOMParser()
      .parseFromString(sanitizeContentHtml('<a href="https://e.org">x</a>'), 'text/html')
      .querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://e.org');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('target')).toBe('_blank');
  });

  it('forces `rel` and no target on a relative link, removing a given target', () => {
    const link = new DOMParser()
      .parseFromString(sanitizeContentHtml('<a href="/en/about" target="_top">x</a>'), 'text/html')
      .querySelector('a');
    expect(link?.getAttribute('href')).toBe('/en/about');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.hasAttribute('target')).toBe(false);
  });

  it('keeps `mailto:`, `tel:` and fragment links', () => {
    const output = sanitizeContentHtml('<a href="mailto:a@b.c">m</a><a href="tel:+358">t</a><a href="#top">f</a>');
    expect(output).toContain('href="mailto:a@b.c"');
    expect(output).toContain('href="tel:+358"');
    expect(output).toContain('href="#top"');
  });

  it('drops a protocol-relative link target', () => {
    expect(sanitizeContentHtml('<a href="//evil.example/p">x</a>')).not.toContain('href');
  });

  it('leaves `sanitizeHtml` on its own profile after a content call', () => {
    sanitizeContentHtml('<a href="https://e.org">x</a>');
    expect(sanitizeHtml('<img src="https://e.org/i.png">')).toContain('<img');
    expect(sanitizeHtml('<a href="https://e.org">x</a>')).toBe('<a href="https://e.org">x</a>');
  });
});

const CONTESTANT_PAYLOADS = [
  '<img src="https://other.example/px.gif">',
  '<form action="https://other.example"><input type="password" name="p"><button>Sign in</button></form>',
  '<div style="position:fixed;inset:0;z-index:9999">Cover</div>',
  '<video src="https://other.example/v.mp4" autoplay></video>'
];

describe('contestant-written text', () => {
  it.each(CONTESTANT_PAYLOADS)('loses every element and attribute of %s as profile text', (payload) => {
    const clean = sanitizeContentHtml(`<p>Hello</p>${payload}`);
    expect(clean).not.toMatch(/<(img|form|input|button|div|video)\b/);
    expect(clean).not.toMatch(/style=|other\.example/);
    expect(clean).toContain('<p>Hello</p>');
  });

  it('keeps the tag, link and image markup built around an answer', () => {
    const clean = sanitizeAnswerHtml(
      '<span class="tag">A</span><a href="https://openvaa.org/x" class="vaa-tag">x</a><img src="https://openvaa.org/i.jpg" alt="An image" data-dark-src="https://openvaa.org/d.jpg">'
    );
    expect(clean).toContain('<span class="tag">A</span>');
    expect(clean).toContain(
      '<img src="https://openvaa.org/i.jpg" alt="An image" data-dark-src="https://openvaa.org/d.jpg">'
    );
    expect(clean).toMatch(/<a [^>]*href="https:\/\/openvaa\.org\/x"[^>]*>x<\/a>/);
    expect(clean).toMatch(/<a [^>]*class="vaa-tag"/);
    expect(clean).toMatch(/<a [^>]*rel="noopener noreferrer"/);
    expect(clean).toMatch(/<a [^>]*target="_blank"/);
  });

  it.each([
    '<form action="https://other.example"><input type="password"></form>',
    '<div style="position:fixed;inset:0">Cover</div>',
    '<span style="position:fixed">x</span>',
    '<img src="javascript:alert(1)" onerror="alert(1)">',
    '<a href="//other.example">x</a>'
  ])('lets %s add no form, style, handler or unsafe URL to an answer', (payload) => {
    const clean = sanitizeAnswerHtml(payload);
    expect(clean).not.toMatch(/<(form|input|div)\b/);
    expect(clean).not.toMatch(/style=|onerror|javascript:|other\.example/);
  });
});
