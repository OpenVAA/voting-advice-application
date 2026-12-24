import { describe, expect, it } from 'vitest';
import { formatIssuePath } from './formatIssuePath';

describe('formatIssuePath', () => {
  it('joins the members and indexes of a path with dots', () => {
    expect(formatIssuePath({ path: ['partnerLogos', 0, 'href'] })).toBe('partnerLogos.0.href');
  });

  it('names an empty path `(root)`', () => {
    expect(formatIssuePath({ path: [] })).toBe('(root)');
  });
});
