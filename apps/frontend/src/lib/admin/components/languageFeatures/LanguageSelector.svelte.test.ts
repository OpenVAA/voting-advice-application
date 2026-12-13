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

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, locales: ['en', 'fi', 'sv'], locale: 'fi' })
}));

const LanguageSelector = (await import('./LanguageSelector.svelte')).default;
const FormField = (await import('../formField/FormField.svelte')).default;

const LABEL = t('adminApp.languageFeatures.targetLanguage.label');
const HELP = t('adminApp.languageFeatures.targetLanguage.help');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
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

  it('offers exactly the locales, labelled by their names, with no placeholder', () => {
    const select = getComboboxByName(render(), LABEL);
    const options = [...select.options].map((o) => ({
      value: o.value,
      label: o.textContent?.trim(),
      disabled: o.disabled
    }));
    expect(options).toEqual([
      { value: 'en', label: t('lang.en'), disabled: false },
      { value: 'fi', label: t('lang.fi'), disabled: false },
      { value: 'sv', label: t('lang.sv'), disabled: false }
    ]);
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
    const field = mount(FormField, { target, props: { kind: 'select', label: 'Bare' } });
    flushSync();
    teardown.push(() => {
      unmount(field);
      target.remove();
    });
    const bare = target.querySelector('select')!;
    expect([...select.classList].sort()).toEqual([...bare.classList].sort());
  });
});
