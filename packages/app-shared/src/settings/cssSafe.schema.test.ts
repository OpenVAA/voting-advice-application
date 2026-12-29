/**
 * The CSS- and HTML-safe string checks of `cssSafe.schema.ts`: `isWebUrl`, the check a partner logo's link passes, and the patterns the database holds in place of the checks.
 */

import { describe, expect, it } from 'vitest';
import { HTTPS_ASSET_URL_PATTERN, isHttpsUrl, isSafeAssetUrl, isWebUrl, WEB_URL_PATTERN } from './cssSafe.schema';

describe('isWebUrl', () => {
  it.each(['https://example.org/a', 'http://example.org', 'https://example.org/path?q=1#x'])('accepts %s', (url) => {
    expect(isWebUrl(url)).toBe(true);
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', '/relative', 'example.org', '', 'ftp://example.org/file'])(
    'refuses %j',
    (url) => {
      expect(isWebUrl(url)).toBe(false);
    }
  );
});

describe('the patterns a JSON Schema holds', () => {
  function matches(pattern: string, url: string): boolean {
    return new RegExp(pattern, 'u').test(url);
  }

  it.each(['https://example.org/a', 'HTTP://example.org', '  https://example.org', '\u0001ht\ntp:example.org'])(
    'WEB_URL_PATTERN takes %j, as isWebUrl does',
    (url) => {
      expect([isWebUrl(url), matches(WEB_URL_PATTERN, url)]).toEqual([true, true]);
    }
  );

  it.each(['javascript:alert("http:")', 'data:text/html,x', '/relative', 'example.org', '', 'ftp://example.org'])(
    'WEB_URL_PATTERN refuses %j',
    (url) => {
      expect(matches(WEB_URL_PATTERN, url)).toBe(false);
    }
  );

  it.each(['https://example.org/a.css', 'HTTPS://example.org/a.css?b=1', '\u0001https:example.org/\u0085'])(
    'HTTPS_ASSET_URL_PATTERN takes %j, as the stylesheet check does',
    (url) => {
      expect([isSafeAssetUrl(url) && isHttpsUrl(url), matches(HTTPS_ASSET_URL_PATTERN, url)]).toEqual([true, true]);
    }
  );

  it.each(['http://example.org/a.css', '/a.css', 'javascript:x', ' https://example.org', "https://example.org/'", ''])(
    'HTTPS_ASSET_URL_PATTERN refuses %j',
    (url) => {
      expect(matches(HTTPS_ASSET_URL_PATTERN, url)).toBe(false);
    }
  );
});
