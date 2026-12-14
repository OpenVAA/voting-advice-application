import { describe, expect, test } from 'vitest';
import { getLinkText } from './linkText';

describe('getLinkText', () => {
  test('gives the registrable label of a host under a single-label suffix', () => {
    expect(getLinkText('https://www.example.com')).toBe('Example');
    expect(getLinkText('https://WWW.Example.COM/path?q=1')).toBe('Example');
  });

  test('gives the registrable label of a host under a multi-label public suffix', () => {
    expect(getLinkText('https://sub.domain.co.uk')).toBe('Domain');
    expect(getLinkText('https://www.yle.fi')).toBe('Yle');
  });

  test('treats a private suffix as a suffix, so a hosted site reads as its owner', () => {
    expect(getLinkText('https://user.github.io')).toBe('User');
  });

  test('gives an internationalised label in Unicode', () => {
    expect(getLinkText('https://xn--mnchen-3ya.de')).toBe('München');
    expect(getLinkText('https://www.münchen.de')).toBe('München');
  });

  test('ignores a trailing dot', () => {
    expect(getLinkText('https://example.com.')).toBe('Example');
  });

  test('cuts a label longer than maxLength, or gives defaultText instead', () => {
    expect(getLinkText('https://www.abcdefghij.com', 5)).toBe('abcde…');
    expect(getLinkText('https://www.abcdefghij.com', 5, 'Link')).toBe('Link');
    expect(getLinkText('https://www.abcdefghij.com', 10)).toBe('Abcdefghij');
  });

  test('measures an internationalised label by its Unicode length', () => {
    expect(getLinkText('https://xn--mnchen-3ya.de', 7)).toBe('München');
  });

  test('gives undefined for a URL with no registrable domain', () => {
    expect(getLinkText('not a url')).toBeUndefined();
    expect(getLinkText('https://localhost')).toBeUndefined();
    expect(getLinkText('https://192.168.0.1')).toBeUndefined();
    expect(getLinkText('https://co.uk')).toBeUndefined();
  });
});
