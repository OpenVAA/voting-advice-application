import { beforeEach, describe, expect, it } from 'vitest';
import { markOnce, resetPreviewEventsForTests } from './previewEvents';

describe('markOnce', () => {
  beforeEach(() => {
    resetPreviewEventsForTests();
  });

  it('is true the first time a kind is marked and false after', () => {
    expect(markOnce('shown')).toBe(true);
    expect(markOnce('shown')).toBe(false);
    expect(markOnce('shown')).toBe(false);
  });

  it('marks each kind on its own', () => {
    expect(markOnce('shown')).toBe(true);
    expect(markOnce('auto')).toBe(true);
    expect(markOnce('auto')).toBe(false);
  });

  it('is true again for both kinds after the reset', () => {
    markOnce('shown');
    markOnce('auto');
    resetPreviewEventsForTests();
    expect(markOnce('shown')).toBe(true);
    expect(markOnce('auto')).toBe(true);
  });
});
