/**
 * `LanguageSelector.svelte`: the kit's select field, named by its visible label, with one option per locale.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { LanguageSelectorProps } from './LanguageSelector.type';

function t(key: string): string {
  return `text:${key}`;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

const ui = vi.hoisted(() => ({ locale: 'fi' }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, locales: ['en', 'fi', 'sv'], locale: ui.locale })
}));

/** The name of a language in a UI locale, as the runtime's `Intl.DisplayNames` gives it. */
function languageName(code: string, uiLocale: string): string {
  return new Intl.DisplayNames([uiLocale], { type: 'language' }).of(code)!;
}

const LanguageSelector = (await import('./LanguageSelector.svelte')).default;
const FormField = (await import('../formField/FormField.svelte')).default;

const LABEL = t('adminApp.languageFeatures.targetLanguage.label');
const HELP = t('adminApp.languageFeatures.targetLanguage.help');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  ui.locale = 'fi';
});

function render(props: LanguageSelectorProps = {}): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(LanguageSelector, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** The select whose accessible name, from its `<label for>` alone, is `name`. */
function getComboboxByName(container: HTMLElement, name: string): HTMLSelectElement {
  const matches = [...container.querySelectorAll('select')].filter((select) => {
    if (select.hasAttribute('aria-label') || select.hasAttribute('aria-labelledby')) return false;
    const label = container.querySelector(`label[for="${select.id}"]`);
    return label?.textContent?.trim() === name;
  });
  expect(matches).toHaveLength(1);
  return matches[0];
}

describe('LanguageSelector', () => {
  it('is named by its visible label, without an aria-label', async () => {
    const target = render();
    const select = getComboboxByName(target, LABEL);
    expect(select.hasAttribute('aria-label')).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('posts under `language` by default, and a given name wins', () => {
    expect(getComboboxByName(render(), LABEL).name).toBe('language');
    expect(getComboboxByName(render({ name: 'targetLanguage' }), LABEL).name).toBe('targetLanguage');
  });

  it("offers exactly the locales, named in the interface's language, with no placeholder", () => {
    const select = getComboboxByName(render(), LABEL);
    const options = [...select.options].map((o) => ({
      value: o.value,
      label: o.textContent?.trim(),
      disabled: o.disabled
    }));
    expect(options).toEqual([
      { value: 'en', label: languageName('en', 'fi'), disabled: false },
      { value: 'fi', label: languageName('fi', 'fi'), disabled: false },
      { value: 'sv', label: languageName('sv', 'fi'), disabled: false }
    ]);
  });

  it('names Finnish "Finnish" in English and "suomi" in Finnish, with the same values', () => {
    function optionOf(target: HTMLElement): HTMLOptionElement {
      return [...getComboboxByName(target, LABEL).options].find((o) => o.value === 'fi')!;
    }
    ui.locale = 'en';
    const inEnglish = optionOf(render());
    expect(inEnglish.textContent?.trim()).toBe('Finnish');
    ui.locale = 'fi';
    const inFinnish = optionOf(render());
    expect(inFinnish.textContent?.trim()).toBe('suomi');
    expect(inEnglish.value).toBe('fi');
    expect(inFinnish.value).toBe('fi');
  });

  it("starts on the context's locale", () => {
    expect(getComboboxByName(render(), LABEL).value).toBe('fi');
  });

  it('ties the help text to the control', () => {
    const target = render();
    const select = getComboboxByName(target, LABEL);
    const describedBy = (select.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    const descriptions = describedBy.map((id) => document.getElementById(id)?.textContent?.trim());
    expect(descriptions).toContain(HELP);
  });

  it("has the kit select field's control classes", () => {
    const select = getComboboxByName(render(), LABEL);
    const target = document.body.appendChild(document.createElement('div'));
    const field = mount(FormField, { target, props: { type: 'select', label: 'Bare' } });
    flushSync();
    teardown.push(() => {
      unmount(field);
      target.remove();
    });
    const bare = target.querySelector('select')!;
    expect([...select.classList].sort()).toEqual([...bare.classList].sort());
  });

  it('offers only the given languages and starts on the first when the current locale is not among them', () => {
    const select = getComboboxByName(render({ languages: ['en', 'sv'] }), LABEL);
    expect([...select.options].map((option) => option.value)).toEqual(['en', 'sv']);
    expect(select.value).toBe('en');
  });

  it('starts on the current locale when it is among the given languages', () => {
    const select = getComboboxByName(render({ languages: ['sv', 'fi'] }), LABEL);
    expect(select.value).toBe('fi');
  });
});
