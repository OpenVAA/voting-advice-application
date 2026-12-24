/**
 * The CSS- and HTML-safe string checks of `cssSafe.schema.ts`: here `isWebUrl`, the check a partner logo's link passes.
 */

import { describe, expect, it } from 'vitest';
import { isWebUrl } from './cssSafe.schema';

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
