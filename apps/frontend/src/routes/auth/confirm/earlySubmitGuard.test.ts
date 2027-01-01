/**
 * The confirm page's head guard, run from its source against a fresh document and window of its own for each case.
 */

import { describe, expect, it } from 'vitest';
import {
  EARLY_SUBMIT_GUARD_SCRIPT,
  EARLY_SUBMIT_GUARD_SOURCE,
  FRAGMENT_FIELD_ATTRIBUTE,
  GUARDED_FORM_ATTRIBUTE,
  HYDRATED_FORM_ATTRIBUTE
} from './earlySubmitGuard';

/**
 * A document holding one form, with the guard installed.
 * @param guarded - Whether the form carries the guard's mark.
 * @param hash - The fragment of the document's address, with its `#`.
 * @returns The window, the document, the form, and the addresses the guard replaced the document's with.
 */
function guardedDocument(
  guarded = true,
  hash = ''
): { window: EventTarget; document: Document; form: HTMLFormElement; replaced: Array<string> } {
  const doc = document.implementation.createHTMLDocument();
  const form = doc.createElement('form');
  if (guarded) form.setAttribute(GUARDED_FORM_ATTRIBUTE, '');
  doc.body.appendChild(form);
  const win = new EventTarget();
  const replaced: Array<string> = [];
  const location = { hash, pathname: '/en/auth/confirm', search: '?type=magiclink' };
  const history = { state: null, replaceState: (_state: unknown, _unused: string, url: string) => replaced.push(url) };
  new Function('window', 'document', 'location', 'history', EARLY_SUBMIT_GUARD_SOURCE)(win, doc, location, history);
  return { window: win, document: doc, form, replaced };
}

/**
 * Dispatch a submit on the form, as a press of its submit button does.
 * @returns Whether the post went ahead, that is, nothing cancelled the submit.
 */
function submit(form: HTMLFormElement): boolean {
  return form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

describe('the early-submit guard', () => {
  it('cancels the submit of a guarded form that has not hydrated', () => {
    const { form } = guardedDocument();
    expect(submit(form)).toBe(false);
  });

  it('lets the submit of a guarded form through once the form is marked hydrated', () => {
    const { form } = guardedDocument();
    form.setAttribute(HYDRATED_FORM_ATTRIBUTE, '');
    expect(submit(form)).toBe(true);
  });

  it('leaves a form without the mark alone', () => {
    const { form } = guardedDocument(false);
    expect(submit(form)).toBe(true);
  });

  it('lets the browser post once a rejection went unhandled, as when the page fails to start', () => {
    const { window, form } = guardedDocument();
    window.dispatchEvent(new Event('unhandledrejection'));
    expect(submit(form)).toBe(true);
  });

  it('lets the browser post once a script failed to load', () => {
    const { window, document, form } = guardedDocument();
    const script = document.createElement('script');
    document.head.appendChild(script);
    window.dispatchEvent(Object.defineProperty(new Event('error'), 'target', { value: script }));
    expect(submit(form)).toBe(true);
  });

  it('keeps guarding after an error of an element that is not a script', () => {
    const { window, document, form } = guardedDocument();
    const image = document.createElement('img');
    window.dispatchEvent(Object.defineProperty(new Event('error'), 'target', { value: image }));
    expect(submit(form)).toBe(false);
  });

  it.each([[false], [true]])(
    'fills an empty marked field from the fragment parameter of its name, hydrated or not (%s)',
    (hydrated) => {
      const { document, form, replaced } = guardedDocument(true, '#token_hash=a%26b&other=x');
      const field = document.createElement('input');
      field.name = 'token_hash';
      field.setAttribute(FRAGMENT_FIELD_ATTRIBUTE, '');
      const unmarked = document.createElement('input');
      unmarked.name = 'other';
      form.append(field, unmarked);
      if (hydrated) form.setAttribute(HYDRATED_FORM_ATTRIBUTE, '');
      submit(form);
      expect(field.value).toBe('a&b');
      expect(unmarked.value).toBe('');
      // The fragment stays for a submit the guard cancels, which the next submit fills from again.
      expect(replaced).toEqual(hydrated ? ['/en/auth/confirm?type=magiclink'] : []);
    }
  );

  it('keeps the value a marked field already holds', () => {
    const { document, form } = guardedDocument(true, '#token_hash=from-the-fragment');
    const field = document.createElement('input');
    field.name = 'token_hash';
    field.value = 'from-the-query';
    field.setAttribute(FRAGMENT_FIELD_ATTRIBUTE, '');
    form.append(field);
    submit(form);
    expect(field.value).toBe('from-the-query');
  });

  it('is written as one script element holding the source', () => {
    const holder = document.createElement('div');
    holder.innerHTML = EARLY_SUBMIT_GUARD_SCRIPT;
    const scripts = holder.querySelectorAll('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].textContent).toBe(EARLY_SUBMIT_GUARD_SOURCE);
  });
});

describe('the content security policy', () => {
  it("allows the guard by the hash of its source, since an inline script without the page's nonce is otherwise blocked", async () => {
    const { createHash } = await import('node:crypto');
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const hash = createHash('sha256').update(EARLY_SUBMIT_GUARD_SOURCE).digest('base64');
    const config = readFileSync(resolve(process.cwd(), 'kit.config.js'), 'utf8');
    expect(config).toContain(`'sha256-${hash}'`);
  });
});
