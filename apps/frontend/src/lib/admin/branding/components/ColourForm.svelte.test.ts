/**
 * `ColourForm.svelte`: the colours group of the branding editor. What the form posts is read from the DOM through `FormData`, as the browser would submit it, and the contrast check and the Save gating are read from the rendered markup.
 *
 * The context's `t` returns its key followed by its parameters.
 */

import { DERIVED_KEYS, staticSettings, THEME_INPUT_KEYS } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { themeFormValues } from '../themeForm';
import type { ThemeInput } from '@openvaa/app-shared';
import type { ColourFormProps } from './ColourForm.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    get locale() {
      return 'en';
    },
    get locales() {
      return ['en'];
    },
    darkMode: false
  })
}));

const { ColourForm } = await import('./index');

const KEY = 'adminApp.branding';
const VERSION = '7f2c1d40-0000-4000-8000-000000000001';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
let submitted: number;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(theme: ThemeInput | undefined, props: Partial<ColourFormProps> = {}) {
  target = document.body.appendChild(document.createElement('div'));
  submitted = 0;
  component = mount(ColourForm, {
    target,
    props: {
      values: themeFormValues(theme),
      hasStoredOverrides: !!(theme?.light.overrides || theme?.dark?.overrides),
      pending: false,
      version: VERSION,
      method: 'POST',
      action: '?/saveColours',
      onsubmit: (event: SubmitEvent) => {
        event.preventDefault();
        submitted++;
      },
      ...props
    } as ColourFormProps
  });
  flushSync();
}

function form(): HTMLFormElement {
  const element = target.querySelector('form');
  if (!element) throw new Error('The form is not rendered');
  return element;
}

function posted(): Record<string, string> {
  return Object.fromEntries([...new FormData(form())].map(([name, value]) => [name, String(value)]));
}

function field(name: string): HTMLInputElement {
  const element = form().querySelector<HTMLInputElement>(`input[type="text"][name="${name}"]`);
  if (!element) throw new Error(`No field is named ${name}`);
  return element;
}

function enter(name: string, text: string): void {
  const element = field(name);
  element.value = text;
  element.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

function choose(value: 'derived' | 'custom'): void {
  const radio = form().querySelector<HTMLInputElement>(`input[type="radio"][name="darkMode"][value="${value}"]`);
  if (!radio) throw new Error(`No radio has the value ${value}`);
  radio.click();
  flushSync();
}

function save(): HTMLButtonElement {
  const button = form().querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!button) throw new Error('The Save button is not rendered');
  return button;
}

function summary(): HTMLElement {
  const id = save()
    .getAttribute('aria-describedby')
    ?.split(' ')
    .find((part) => part.endsWith('-contrast-summary'));
  const element = id ? document.getElementById(id) : null;
  if (!element) throw new Error('The Save button is not described by the contrast summary');
  return element;
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function namesStartingWith(prefix: string): Array<string> {
  return Object.keys(posted()).filter((name) => name.startsWith(prefix));
}

describe('the dark scheme', () => {
  it('is derived by default with no stored dark theme, and the form then posts no dark field', () => {
    render(undefined);
    expect(form().querySelector<HTMLInputElement>('input[value="derived"]')?.checked).toBe(true);
    expect(form().querySelector('[name^="dark."]')).toBeNull();
    expect(textOf(form())).toContain(`${KEY}.colours.dark.derivedNote`);
    const values = posted();
    expect(values.darkMode).toBe('derived');
    expect(values.expectedVersion).toBe(VERSION);
    for (const key of THEME_INPUT_KEYS) expect(values[`light.${key}`]).toBe(staticSettings.colors.light[key]);
    expect(namesStartingWith('dark.')).toEqual([]);
  });

  it('shows the dark fields prefilled when set myself, hides them when derived again, and restores what was typed', () => {
    render(undefined);
    choose('custom');
    expect(namesStartingWith('dark.').sort()).toEqual([...THEME_INPUT_KEYS, 'tint'].map((key) => `dark.${key}`).sort());
    expect(field('dark.primary').value).toBe(staticSettings.colors.dark!.primary);
    enter('dark.primary', '#123456');
    choose('derived');
    expect(namesStartingWith('dark.')).toEqual([]);
    expect(posted().darkMode).toBe('derived');
    choose('custom');
    expect(field('dark.primary').value).toBe('#123456');
  });

  it('starts as set myself when the stored theme has a dark scheme', () => {
    render({ light: staticSettings.colors.light, dark: { ...staticSettings.colors.dark!, primary: '#7799ee' } });
    expect(form().querySelector<HTMLInputElement>('input[value="custom"]')?.checked).toBe(true);
    expect(posted()['dark.primary']).toBe('#7799ee');
  });
});

describe('the contrast check and Save', () => {
  it('passes the default colours, and Save is enabled and described by the summary', async () => {
    render(undefined);
    expect(textOf(summary())).toContain(`${KEY}.contrast.allPass`);
    expect(save().getAttribute('aria-disabled')).toBeNull();
    expect(save().disabled).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('lists failures when the primary colour equals the background, blocks Save and focuses the summary', async () => {
    render(undefined);
    enter('light.primary', staticSettings.colors.light['base-100']);
    expect(summary().querySelectorAll('li').length).toBeGreaterThan(0);
    expect(save().getAttribute('aria-disabled')).toBe('true');
    expect(save().getAttribute('aria-describedby')).toContain(summary().id);
    save().click();
    flushSync();
    await tick();
    expect(document.activeElement).toBe(summary());
    expect(submitted).toBe(0);
  });

  it('waits while a field is not a colour, blocks Save and focuses that field', async () => {
    render(undefined);
    enter('light.accent', 'zzz');
    expect(textOf(form())).toContain('components.input.error.invalidColor');
    expect(textOf(summary())).toBe(`${KEY}.contrast.waiting`);
    expect(save().getAttribute('aria-disabled')).toBe('true');
    save().click();
    flushSync();
    await tick();
    expect(document.activeElement).toBe(field('light.accent'));
    expect(submitted).toBe(0);
  });

  it('marks an emptied brand colour as required and waits', () => {
    render(undefined);
    enter('light.neutral', '');
    expect(textOf(form())).toContain(`${KEY}.colours.errors.required`);
    expect(textOf(summary())).toBe(`${KEY}.contrast.waiting`);
    expect(save().getAttribute('aria-disabled')).toBe('true');
  });

  it('blocks Save with the given reason, and focuses it on a press', async () => {
    render(undefined, { blockedReasonId: 'test-invalid-stored' });
    const reason = document.body.appendChild(document.createElement('div'));
    reason.id = 'test-invalid-stored';
    reason.tabIndex = -1;
    try {
      expect(save().getAttribute('aria-disabled')).toBe('true');
      expect(save().getAttribute('aria-describedby')?.split(' ')[0]).toBe('test-invalid-stored');
      save().click();
      flushSync();
      await tick();
      expect(document.activeElement).toBe(reason);
      expect(submitted).toBe(0);
    } finally {
      reason.remove();
    }
  });

  it('is natively disabled while a submit is pending, and the form is busy', () => {
    render(undefined, { pending: true });
    expect(save().disabled).toBe(true);
    expect(save().getAttribute('aria-disabled')).toBeNull();
    expect(form().getAttribute('aria-busy')).toBe('true');
  });

  it('submits when nothing blocks it', () => {
    render(undefined);
    save().click();
    flushSync();
    expect(submitted).toBe(1);
  });
});

describe('the Advanced section', () => {
  it('is collapsed with no stored override', () => {
    render(undefined);
    const toggle = form().querySelector('button[aria-expanded]');
    expect(textOf(toggle)).toBe(`${KEY}.colours.advanced.title`);
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(form().querySelector('[name*=".overrides."]')).toBeNull();
  });

  it('is expanded with a stored override, one field per calculated key, and posts it', () => {
    render({ light: { ...staticSettings.colors.light, overrides: { 'base-200': '#eeeeee' } } });
    const toggle = form().querySelector('button[aria-expanded]');
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(namesStartingWith('light.overrides.').sort()).toEqual(
      DERIVED_KEYS.map((key) => `light.overrides.${key}`).sort()
    );
    expect(posted()['light.overrides.base-200']).toBe('#eeeeee');
    enter('light.overrides.primary-content', '#ffffff');
    expect(posted()['light.overrides.primary-content']).toBe('#ffffff');
  });

  it('drops an override entry it refused when collapsed, so the check no longer waits for it', () => {
    render({ light: { ...staticSettings.colors.light, overrides: { 'base-200': '#eeeeee' } } });
    enter('light.overrides.base-200', 'zzz');
    expect(textOf(summary())).toBe(`${KEY}.contrast.waiting`);
    form().querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
    flushSync();
    expect(textOf(summary())).toContain(`${KEY}.contrast.allPass`);
    expect(posted()['light.overrides.base-200']).toBe('#eeeeee');
  });

  it('still posts the overrides once collapsed', () => {
    render({ light: { ...staticSettings.colors.light, overrides: { 'base-200': '#eeeeee' } } });
    form().querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
    flushSync();
    expect(form().querySelector('input[type="text"][name*=".overrides."]')).toBeNull();
    expect(posted()['light.overrides.base-200']).toBe('#eeeeee');
  });
});

describe('the scheme backgrounds', () => {
  it('reports the light and the derived dark base-100 at once, and again after an edit', () => {
    const reported: Array<{ light: string; dark: string }> = [];
    render(undefined, { onBackgrounds: (backgrounds) => reported.push(backgrounds) });
    expect(reported.at(-1)?.light).toBe(staticSettings.colors.light['base-100']);
    expect(reported.at(-1)?.dark).toMatch(/^#[0-9a-f]{6}$/);
    expect(reported.at(-1)?.dark).not.toBe(reported.at(-1)?.light);
    enter('light.base-100', '#fafafa');
    expect(reported.at(-1)?.light).toBe('#fafafa');
  });

  it('reports the dark base-100 as set by hand', () => {
    const reported: Array<{ light: string; dark: string }> = [];
    render(undefined, { onBackgrounds: (backgrounds) => reported.push(backgrounds) });
    choose('custom');
    enter('dark.base-100', '#101010');
    expect(reported.at(-1)?.dark).toBe('#101010');
  });

  it('keeps the last backgrounds while a field is in error', () => {
    const reported: Array<{ light: string; dark: string }> = [];
    render(undefined, { onBackgrounds: (backgrounds) => reported.push(backgrounds) });
    const count = reported.length;
    enter('light.accent', 'zzz');
    expect(reported.length).toBe(count);
  });
});
