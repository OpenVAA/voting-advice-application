/**
 * `LocalizedField.svelte`: a labelled input per locale, named, language-tagged and prefilled, the first one alone required, and the translations folded where they are not expected.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reveal } from '#lib/admin/components/errorSummary/index.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { LocalizedFieldProps } from './LocalizedField.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));

const LocalizedField = (await import('./LocalizedField.svelte')).default;

const LOCALES = [
  { code: 'en', name: 'English' },
  { code: 'fi', name: 'Suomi' },
  { code: 'sv', name: 'Svenska' }
];

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: LocalizedFieldProps): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(LocalizedField, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

describe('LocalizedField', () => {
  it('renders a named, language-tagged and labelled input per locale, the first alone required', async () => {
    const target = render({
      label: 'Name',
      name: 'name',
      locales: LOCALES,
      testIdPrefix: 'p',
      required: true,
      values: { en: 'Alpha', sv: 'Alfa' }
    });
    const fieldset = target.querySelector('fieldset')!;
    expect(fieldset.querySelector('legend')?.textContent?.trim()).toBe('Name');
    const inputs = [...fieldset.querySelectorAll('input')];
    expect(inputs.map((input) => [input.name, input.lang, input.dataset.testid, input.required, input.value])).toEqual([
      ['name.en', 'en', 'p-en', true, 'Alpha'],
      ['name.fi', 'fi', 'p-fi', false, ''],
      ['name.sv', 'sv', 'p-sv', false, 'Alfa']
    ]);
    expect(inputs.map((input) => input.getAttribute('aria-label'))).toEqual(
      LOCALES.map(({ name }) => t('adminApp.components.localizedField.inputLabel', { field: 'Name', language: name }))
    );
    expect(inputs.map((input) => input.closest('[hidden]'))).toEqual([null, null, null]);
    await expectNoAxeViolations(target);
  });

  it('renders a textarea per locale when multiline', async () => {
    const target = render({ label: 'Info', name: 'info', locales: LOCALES, multiline: true });
    const textareas = [...target.querySelectorAll('textarea')];
    expect(textareas.map((textarea) => textarea.name)).toEqual(['info.en', 'info.fi', 'info.sv']);
    expect(target.querySelectorAll('input')).toHaveLength(0);
    await expectNoAxeViolations(target);
  });

  it("tells every text on each input, the changed one's by its locale", () => {
    const onChange = vi.fn();
    const target = render({
      label: 'Name',
      name: 'name',
      locales: LOCALES,
      values: { en: 'Alpha', sv: 'Alfa', da: 'Alfa' },
      onChange
    });
    const input = target.querySelector<HTMLInputElement>('input[name="name.fi"]')!;
    input.value = 'Alfa';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onChange.mock.calls).toEqual([[{ en: 'Alpha', fi: 'Alfa', sv: 'Alfa', da: 'Alfa' }]]);
  });

  it('folds translations that are not expected, counts them, and posts them', async () => {
    const target = render({
      label: 'Name',
      name: 'name',
      locales: LOCALES,
      testIdPrefix: 'p',
      values: { en: 'Alpha', sv: 'Alfa' }
    });
    const [en, fi, sv] = target.querySelectorAll('input');
    expect([en, fi, sv].map((input) => !input.closest('[hidden]'))).toEqual([true, false, false]);
    const toggle = target.querySelector('button')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('{"filled":2,"total":3}');
    await expectNoAxeViolations(target);
    toggle.click();
    flushSync();
    expect(fi.closest('[hidden]')).toBeNull();
    toggle.click();
    flushSync();
    reveal(sv);
    flushSync();
    expect(sv.closest('[hidden]')).toBeNull();
  });

  it('marks a required field while its first language is empty', () => {
    const target = render({ label: 'Name', name: 'name', locales: LOCALES, required: true });
    expect(target.querySelector('[data-testid="required-mark"]')).not.toBeNull();
    const input = target.querySelector('input')!;
    input.value = 'Alpha';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(target.querySelector('[data-testid="required-mark"]')).toBeNull();
  });

  it('gives no input a test id without a prefix', async () => {
    const target = render({ label: 'Name', name: 'name', locales: LOCALES });
    expect(target.querySelectorAll('[data-testid]')).toHaveLength(0);
    await expectNoAxeViolations(target);
  });

  it("describes the fieldset by its hint, its error and then the caller's ids", () => {
    const target = render({
      id: 'f',
      label: 'Name',
      name: 'name',
      locales: LOCALES,
      hint: 'A hint',
      error: 'An error',
      'aria-describedby': 'f-missing'
    });
    expect(target.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe('f-hint f-error f-missing');
  });

  it("describes the fieldset by the caller's ids alone when it has no hint or error", () => {
    const target = render({ id: 'f', label: 'Name', name: 'name', locales: LOCALES, 'aria-describedby': 'f-missing' });
    expect(target.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe('f-missing');
  });
});
