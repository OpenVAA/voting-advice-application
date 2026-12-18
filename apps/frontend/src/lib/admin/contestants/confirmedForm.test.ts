/**
 * `confirmedForm.ts`: a form without a submit button is submitted only when valid, and Enter in its field does not submit it.
 */

import { describe, expect, it, vi } from 'vitest';
import { preventImplicitSubmit, submitIfValid } from './confirmedForm';

function form(valid: boolean): HTMLFormElement {
  const element = document.createElement('form');
  vi.spyOn(element, 'reportValidity').mockReturnValue(valid);
  vi.spyOn(element, 'requestSubmit').mockImplementation(() => undefined);
  return element;
}

describe('submitIfValid', () => {
  it('submits a valid form', () => {
    const valid = form(true);
    submitIfValid(valid);
    expect(valid.requestSubmit).toHaveBeenCalledOnce();
  });

  it('reports an invalid form and does not submit it', () => {
    const invalid = form(false);
    submitIfValid(invalid);
    expect(invalid.reportValidity).toHaveBeenCalledOnce();
    expect(invalid.requestSubmit).not.toHaveBeenCalled();
  });

  it('does nothing before the form is mounted', () => {
    expect(() => submitIfValid(undefined)).not.toThrow();
  });
});

describe('preventImplicitSubmit', () => {
  it('cancels Enter and lets every other key through', () => {
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    preventImplicitSubmit(enter);
    expect(enter.defaultPrevented).toBe(true);
    const letter = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
    preventImplicitSubmit(letter);
    expect(letter.defaultPrevented).toBe(false);
  });
});
