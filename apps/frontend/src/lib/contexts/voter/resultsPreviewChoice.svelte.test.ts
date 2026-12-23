/**
 * The voter's open or closed choice for the results preview, kept in `sessionStorage` for the session. A stored value that is not a boolean reads as no choice.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

const { resultsPreviewChoice } = await import('./resultsPreviewChoice.svelte');

const KEY = 'voterContext-resultsPreviewOpen';

afterEach(() => {
  sessionStorage.clear();
});

describe('resultsPreviewChoice', () => {
  it('reads null when nothing is stored', () => {
    expect(resultsPreviewChoice().current).toBeNull();
  });

  it.each([['"yes"'], ['1'], ['{"open":true}']])('reads null when the stored value is %s', (stored) => {
    sessionStorage.setItem(KEY, stored);
    expect(resultsPreviewChoice().current).toBeNull();
  });

  it('reads a stored boolean', () => {
    sessionStorage.setItem(KEY, 'true');
    expect(resultsPreviewChoice().current).toBe(true);
  });

  it('set persists a boolean', () => {
    const choice = resultsPreviewChoice();
    choice.set(false);
    expect(choice.current).toBe(false);
    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toBe(false);
  });

  it('reset writes null', () => {
    const choice = resultsPreviewChoice();
    choice.set(true);
    choice.reset();
    expect(choice.current).toBeNull();
    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toBeNull();
  });
});
