/**
 * `PartnerLogoForm.svelte`: the form of one partner logo. What the save and the removal forms post is read through `FormData` of each form, as the browser would submit it, so the inputs that belong to the save form by their `form` attribute are included.
 *
 * The context's `t` returns its key followed by its parameters.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setProjectLocales } from '#lib/i18n/index.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { BrandingPartnerLogoSummary } from '../brandingAction.type';
import type { PartnerLogoFormProps } from './PartnerLogoForm.type';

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
    get locale() {
      return 'en';
    },
    locales: staticSettings.supportedLocales.map(({ code }) => code),
    darkMode: false
  })
}));

const { PartnerLogoForm } = await import('./index');

const KEY = 'adminApp.branding.partnerLogos';
const VERSION = '7f2c1d40-0000-4000-8000-000000000020';
const BASE = 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding';
const LOCALES = staticSettings.supportedLocales.map(({ code }) => code);

const ENTRY: BrandingPartnerLogoSummary = {
  id: 'a3b0c6f2-1d2e-4f50-9a7b-0c1d2e3f4a5b',
  url: `${BASE}/a.png`,
  urlDark: `${BASE}/a-dark.png`,
  byLocale: { fi: { url: `${BASE}/a-fi.png`, urlDark: null } },
  alt: { en: 'Partner A', fi: 'Kumppani A' },
  href: 'https://partner-a.example/'
};

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
/** The forms submitted, with what each posted. */
let submissions: Array<{ action: string; values: Record<string, string> }>;

function stringsOf(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(form)].filter(([, value]) => typeof value === 'string').map(([name, value]) => [name, value])
  ) as Record<string, string>;
}

function captureSubmit(event: Event): void {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  submissions.push({ action: form.getAttribute('action') ?? '', values: stringsOf(form) });
}

afterEach(() => {
  setProjectLocales(null);
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  document.removeEventListener('submit', captureSubmit, true);
});

function render(props: Partial<PartnerLogoFormProps> = {}, theme: 'light' | 'dark' = 'light'): void {
  target = document.body.appendChild(document.createElement('div'));
  target.setAttribute('data-theme', theme);
  submissions = [];
  document.addEventListener('submit', captureSubmit, true);
  component = mount(PartnerLogoForm, {
    target,
    props: { version: VERSION, pending: false, submit: () => undefined, ...props } as PartnerLogoFormProps
  });
  flushSync();
}

/** Render the form of a stored entry that can be replaced, as reloaded page data replaces it. */
function renderReloadable(entry: BrandingPartnerLogoSummary): (next: BrandingPartnerLogoSummary) => void {
  target = document.body.appendChild(document.createElement('div'));
  const props = $state({ entry, position: 1, version: VERSION, pending: false, submit: () => undefined });
  component = mount(PartnerLogoForm, { target, props });
  flushSync();
  return (next) => {
    props.entry = next;
    flushSync();
  };
}

/** The preview of the file chosen in an input, or `null` while it shows none. */
function chosenPreview(testId: string): Element | null {
  return target.querySelector(`[data-testid="${testId}"] img[src^="data:"]`);
}

function saveForm(): HTMLFormElement {
  const form = target.querySelector<HTMLFormElement>('form[data-testid="branding-partner-logo-form"]');
  if (!form) throw new Error('The save form is not rendered');
  return form;
}

function fileInput(name: string): HTMLInputElement {
  const input = target.querySelector<HTMLInputElement>(`input[type="file"][name="${name}"]`);
  if (!input) throw new Error(`No file input ${name}`);
  return input;
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function describedText(element: Element): string {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => textOf(document.getElementById(id)))
    .join(' ');
}

function chooseFile(input: HTMLInputElement, name: string): void {
  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, { type: 'image/png' });
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

describe('PartnerLogoForm — a new partner logo', () => {
  it('posts to savePartnerLogo with the version and no id, and needs a light file', () => {
    render();
    const form = saveForm();
    expect(form.getAttribute('method')).toBe('POST');
    expect(form.getAttribute('action')).toBe('?/savePartnerLogo');
    expect(form.getAttribute('enctype')).toBe('multipart/form-data');
    const values = stringsOf(form);
    expect(values.expectedVersion).toBe(VERSION);
    expect(values).not.toHaveProperty('id');
    expect(textOf(target.querySelector('legend'))).toBe(`${KEY}.new`);
    const light = fileInput('light');
    expect(light.form).toBe(form);
    expect(textOf(target.querySelector('[data-testid="branding-partner-logo-file-light"]'))).toContain(
      'common.required'
    );
    expect(textOf(target.querySelector('[data-testid="branding-partner-logo-file-dark"]'))).not.toContain(
      'common.required'
    );
  });

  it('takes the partner types for every file, and states them with the limits', () => {
    render();
    for (const name of [
      'light',
      'dark',
      ...LOCALES.flatMap((code) => [`locale.${code}.light`, `locale.${code}.dark`])
    ]) {
      const input = fileInput(name);
      expect(input.getAttribute('accept')).toBe('image/png,image/jpeg,image/webp,image/svg+xml');
      expect(input.form).toBe(saveForm());
    }
    const info = `${KEY}.fileInfo{"types":"PNG, JPEG, WebP, or SVG","size":"512 kB","svgSize":"128 kB"}`;
    expect(describedText(fileInput('light')).split(info)).toHaveLength(2);
  });

  it('enables the dark file once a light file is chosen', async () => {
    render();
    expect(fileInput('dark').disabled).toBe(true);
    expect(describedText(fileInput('dark'))).toContain('adminApp.branding.images.darkNeedsLight');
    chooseFile(fileInput('light'), 'partner.png');
    await vi.waitFor(() => expect(fileInput('dark').disabled).toBe(false));
    expect(describedText(fileInput('dark'))).not.toContain('adminApp.branding.images.darkNeedsLight');
  });

  it('disables a locale’s dark file until its light one is chosen, and names that one', async () => {
    render();
    expect(fileInput('locale.fi.light').disabled).toBe(false);
    const dark = fileInput('locale.fi.dark');
    expect(dark.disabled).toBe(true);
    const image = `${KEY}.localeLight${JSON.stringify({ language: 'lang.fi' })}`;
    expect(describedText(dark)).toContain(
      `adminApp.branding.images.locale.needsLocaleImage${JSON.stringify({ image })}`
    );
    chooseFile(fileInput('locale.fi.light'), 'partner-fi.png');
    await vi.waitFor(() => expect(dark.disabled).toBe(false));
  });

  it('holds each locale’s replacement files in a disclosure, labelled with the language', () => {
    render();
    const details = target.querySelector<HTMLDetailsElement>('details[data-testid="branding-partner-logo-locales"]')!;
    expect(textOf(details.querySelector('summary'))).toBe(`${KEY}.localeImages`);
    for (const code of LOCALES) {
      expect(details.contains(fileInput(`locale.${code}.light`))).toBe(true);
      expect(details.contains(fileInput(`locale.${code}.dark`))).toBe(true);
    }
    expect(textOf(details)).toContain(`${KEY}.localeLight{"language":"lang.fi"}`);
    expect(textOf(details)).toContain(`${KEY}.localeDark{"language":"lang.fi"}`);
  });

  it('posts the alt text of every locale and the link as typed', () => {
    render();
    const alt = target.querySelector('[data-testid="branding-partner-logo-alt"]');
    expect(alt).not.toBeNull();
    const href = target.querySelector<HTMLInputElement>(
      '[data-testid="branding-partner-logo-href"] input[type="url"]'
    )!;
    href.value = 'https://partner.example/';
    href.dispatchEvent(new Event('input', { bubbles: true }));
    href.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    const values = stringsOf(saveForm());
    for (const code of LOCALES) expect(values).toHaveProperty(`alt.${code}`, '');
    expect(values.href).toBe('https://partner.example/');
  });

  it('shows and posts only the locales the project offers', () => {
    setProjectLocales(['en', 'sv']);
    render();
    const names = [...saveForm().elements].map((element) => (element as HTMLInputElement).name);
    expect(names.filter((name) => name.startsWith('alt.')).sort()).toEqual(['alt.en', 'alt.sv']);
    expect(names.filter((name) => name.startsWith('locale.')).sort()).toEqual([
      'locale.en.dark',
      'locale.en.light',
      'locale.sv.dark',
      'locale.sv.light'
    ]);
  });

  it('calls onCancel from Cancel', () => {
    const onCancel = vi.fn();
    render({ onCancel });
    target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-cancel"]')!.click();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(submissions).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('passes axe in the %s scheme', async (theme) => {
    render({}, theme);
    await expectNoAxeViolations(target);
  });
});

describe('PartnerLogoForm — a stored partner logo', () => {
  it('posts its id, its alt text and its link', () => {
    render({ entry: ENTRY, position: 2 });
    const values = stringsOf(saveForm());
    expect(values.id).toBe(ENTRY.id);
    expect(values['alt.en']).toBe('Partner A');
    expect(values['alt.fi']).toBe('Kumppani A');
    expect(values.href).toBe('https://partner-a.example/');
    expect(textOf(target.querySelector('legend'))).toBe(`${KEY}.entry{"position":2}`);
    expect(textOf(target.querySelector('[data-testid="branding-partner-logo-file-light"]'))).not.toContain(
      'common.required'
    );
    expect(fileInput('dark').disabled).toBe(false);
    expect(target.querySelector(`img[src="${ENTRY.url}"]`)).not.toBeNull();
    expect(target.querySelector(`img[src="${ENTRY.urlDark}"]`)?.closest('[data-theme="dark"]')).not.toBeNull();
  });

  it('keeps showing the chosen file when the entry reloads with the same address', async () => {
    const reload = renderReloadable(ENTRY);
    chooseFile(fileInput('light'), 'new.png');
    await vi.waitFor(() => expect(chosenPreview('branding-partner-logo-file-light')).not.toBeNull());
    reload({ ...ENTRY, urlDark: null });
    expect(target.querySelector(`img[src="${ENTRY.urlDark}"]`)).toBeNull();
    expect(chosenPreview('branding-partner-logo-file-light')).not.toBeNull();
  });

  it('disables a locale’s dark file when its light image is removed, also with a replacement chosen before', async () => {
    const reload = renderReloadable(ENTRY);
    chooseFile(fileInput('locale.fi.light'), 'new.png');
    await vi.waitFor(() => expect(chosenPreview('branding-partner-logo-file-locale-fi-light')).not.toBeNull());
    reload({ ...ENTRY, byLocale: {} });
    expect(chosenPreview('branding-partner-logo-file-locale-fi-light')).toBeNull();
    expect(fileInput('locale.fi.dark').disabled).toBe(true);
    chooseFile(fileInput('locale.fi.light'), 'newer.png');
    await vi.waitFor(() => expect(fileInput('locale.fi.dark').disabled).toBe(false));
  });

  it('removes its dark image by its own form, after a confirmation', async () => {
    render({ entry: ENTRY, position: 1 });
    target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-remove-dark"]')!.click();
    flushSync();
    await tick();
    expect(textOf(target)).toContain(`${KEY}.removeImageConfirm`);
    target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-remove-dark-confirm"]')!.click();
    flushSync();
    await tick();
    expect(submissions).toEqual([
      {
        action: '?/removePartnerLogoImage',
        values: { id: ENTRY.id, variant: 'dark', expectedVersion: VERSION }
      }
    ]);
  });

  it('removes a locale’s replacement image by its own form, and offers no removal for an image it does not hold', async () => {
    render({ entry: ENTRY, position: 1 });
    expect(target.querySelector('[data-testid="branding-partner-logo-remove-locale-fi-dark"]')).toBeNull();
    expect(target.querySelector('[data-testid="branding-partner-logo-remove-locale-sv-light"]')).toBeNull();
    target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-remove-locale-fi-light"]')!.click();
    flushSync();
    await tick();
    expect(textOf(target)).toContain(`${KEY}.removeImageConfirm`);
    expect(textOf(target)).not.toContain('adminApp.branding.images.locale.removeWithDarkConfirm');
    target
      .querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-remove-locale-fi-light-confirm"]')!
      .click();
    flushSync();
    await tick();
    expect(submissions).toEqual([
      {
        action: '?/removePartnerLogoImage',
        values: { id: ENTRY.id, variant: 'locale.fi.light', expectedVersion: VERSION }
      }
    ]);
  });

  it('asks to remove a locale’s light image with its dark one when it has both', async () => {
    const byLocale = { fi: { url: `${BASE}/a-fi.png`, urlDark: `${BASE}/a-fi-dark.png` } };
    render({ entry: { ...ENTRY, byLocale }, position: 1 });
    target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-remove-locale-fi-light"]')!.click();
    flushSync();
    await tick();
    const image = `${KEY}.localeLight${JSON.stringify({ language: 'lang.fi' })}`;
    expect(textOf(target)).toContain(
      `adminApp.branding.images.locale.removeWithDarkConfirm${JSON.stringify({ image })}`
    );
    expect(textOf(target)).not.toContain(`${KEY}.removeImageConfirm`);
  });

  it('blocks Save and Remove while a reason is given, described by it, and marks the form busy while pending', () => {
    const reason = document.body.appendChild(document.createElement('p'));
    reason.id = 'blocked-reason';
    reason.textContent = 'Blocked';
    render({ entry: ENTRY, position: 1, blockedReasonId: 'blocked-reason' });
    const save = target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-save"]')!;
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(save.getAttribute('aria-describedby')).toContain('blocked-reason');
    const remove = target.querySelector('[data-testid="branding-partner-logo-remove-dark"]')!;
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(remove.getAttribute('aria-describedby')).toContain('blocked-reason');
    expect(saveForm().getAttribute('aria-busy')).toBeNull();
    reason.remove();
    unmount(component!);
    target.remove();
    render({ entry: ENTRY, position: 1, pending: true });
    expect(saveForm().getAttribute('aria-busy')).toBe('true');
  });

  it.each(['light', 'dark'] as const)('passes axe in the %s scheme', async (theme) => {
    render({ entry: ENTRY, position: 1 }, theme);
    await expectNoAxeViolations(target);
  });
});

describe('PartnerLogoForm — the issues of a refused save', () => {
  it('open the disclosure of a locale image at fault and focus it', () => {
    render({
      entry: ENTRY,
      position: 2,
      issues: [{ path: 'partnerLogos.1.byLocale.sv.path', message: 'Expected a light image' }]
    });
    const field = target.querySelector('[data-testid="branding-partner-logo-file-locale-sv-light"]')!;
    expect(textOf(field)).toContain('adminApp.branding.errors.imageMissing');
    expect(target.querySelector('details')?.open).toBe(true);
    expect(document.activeElement).toBe(field.querySelector('[data-testid="input-image-upload"]'));
  });

  it('at another entry are listed above Save and mark no field', () => {
    render({
      entry: ENTRY,
      position: 2,
      issues: [{ path: 'partnerLogos.0.href', message: 'Expected an http or https URL' }]
    });
    expect(textOf(target)).not.toContain('adminApp.branding.errors.');
    expect(textOf(target.querySelector('[data-testid="branding-other-issues"]'))).toBe(
      'partnerLogos.0.href: Expected an http or https URL'
    );
  });
});
