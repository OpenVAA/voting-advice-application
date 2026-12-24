/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { normaliseHost } from './hostName';

describe('normaliseHost', () => {
  it.each([
    ['padding, case, a trailing dot and a port', ' A.Example.ORG.:443 ', 'a.example.org'],
    ['several trailing dots', 'x.zone..', 'x.zone'],
    ['an empty host', '', ''],
    // An IPv6 literal does not survive the cut at the first colon, which is why a deployment host is never one.
    ['an IPv6 literal with a port', '[::1]:5173', '['],
    ['a port', 'localhost:5173', 'localhost'],
    ['a host already normal', 'admin.vaalit.example', 'admin.vaalit.example']
  ])('normalises %s', (_label, raw, expected) => {
    expect(normaliseHost(raw)).toBe(expected);
  });
});
