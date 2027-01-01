/**
 * `ImageSlotForm.svelte`: one image slot of the branding editor. What the save and the removal forms send is read through `FormData` of each form, as the browser would submit it, so the inputs that belong to the save form by their `form` attribute are included.
 *
 * The context's `t` returns its key followed by its parameters.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setProjectLocales } from '#lib/i18n/index.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { IMAGE_SLOTS, PAGE_HERO_SLOTS } from '../brandingGroups';
import { textFieldsOf } from '../brandingSend';
import { recordSend, submitForm } from '../brandingSend.testUtils';
import type { BrandingImageSummary } from '../brandingAction.type';
import type { ImageSlot, PageHeroSlot } from '../brandingGroups';
import type { ImageSlotFormProps } from './ImageSlotForm.type';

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

const { ImageSlotForm } = await import('./index');

const KEY = 'adminApp.branding.images';
const VERSION = '7f2c1d40-0000-4000-8000-000000000003';
const LIGHT_URL = 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding/a.png';
const DARK_URL = 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding/b.png';
const EMPTY: BrandingImageSummary = { url: null, urlDark: null, byLocale: {}, alt: null };

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
let recorded = recordSend();

afterEach(() => {
  setProjectLocales(null);
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(
  imageSlot: ImageSlot | PageHeroSlot,
  current: BrandingImageSummary,
  props: Partial<ImageSlotFormProps> = {}
) {
  target = document.body.appendChild(document.createElement('div'));
  recorded = recordSend();
  component = mount(ImageSlotForm, {
    target,
    props: {
      imageSlot,
      current,
      pending: false,
      version: VERSION,
      send: recorded.send,
      ...props
    } as ImageSlotFormProps
  });
  flushSync();
}

/** Render the front page poster on a `current` that can be replaced, as reloaded page data replaces it. */
function renderReloadable(current: BrandingImageSummary): (next: BrandingImageSummary) => void {
  target = document.body.appendChild(document.createElement('div'));
  const props = $state({
    imageSlot: 'poster' as ImageSlot,
    current,
    pending: false,
    version: VERSION,
    send: recorded.send
  });
  component = mount(ImageSlotForm, { target, props });
  flushSync();
  return (next) => {
    props.current = next;
    flushSync();
  };
}

function saveForm(): HTMLFormElement {
  const form = target.querySelector<HTMLFormElement>('form[data-save]');
  if (!form) throw new Error('The save form is not rendered');
  return form;
}

/** The Save of the slot, which stands outside its form and submits it. */
function saveButton(): HTMLButtonElement {
  const [save] = [...saveForm().elements].filter(
    (element): element is HTMLButtonElement => element instanceof HTMLButtonElement && element.type === 'submit'
  );
  if (!save) throw new Error('The save form has no Save');
  return save;
}

function posted(): Record<string, string> {
  return textFieldsOf(new FormData(saveForm()));
}

/** What a form gives its Command. */
function payloadOf(form: HTMLFormElement): unknown {
  submitForm(form);
  return recorded.sent.at(-1)?.payload;
}

function fileInput(variant: 'light' | 'dark'): HTMLInputElement {
  const input = target.querySelector<HTMLInputElement>(`input[type="file"][name="${variant}"]`);
  if (!input) throw new Error(`No ${variant} file input`);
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

describe('a front page image slot', () => {
  it('takes PNG, JPEG and WebP for both variants, the dark one only once there is a light one', async () => {
    render('poster', EMPTY);
    for (const variant of ['light', 'dark'] as const) {
      const input = fileInput(variant);
      expect(input.getAttribute('accept')).toBe('image/png,image/jpeg,image/webp');
      expect(input.form).toBe(saveForm());
      expect(input.getAttribute('aria-labelledby')).toBeTruthy();
    }
    expect(describedText(fileInput('light'))).toContain(`${KEY}.sizeInfo`);
    expect(fileInput('dark').disabled).toBe(true);
    expect(describedText(fileInput('dark'))).toContain(`${KEY}.darkNeedsLight`);
    chooseFile(fileInput('light'), 'front.png');
    await vi.waitFor(() => expect(fileInput('dark').disabled).toBe(false));
    await expectNoAxeViolations(target);
  });

  it('enables the dark input when a light image is stored', () => {
    render('poster', { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: null });
    expect(fileInput('dark').disabled).toBe(false);
  });

  it('disables the dark input again when the light image is saved and then removed', async () => {
    const reload = renderReloadable(EMPTY);
    chooseFile(fileInput('light'), 'front.png');
    await vi.waitFor(() => expect(fileInput('dark').disabled).toBe(false));
    reload({ url: LIGHT_URL, urlDark: null, byLocale: {}, alt: null });
    expect(fileInput('dark').disabled).toBe(false);
    reload({ url: null, urlDark: null, byLocale: {}, alt: null });
    expect(fileInput('dark').disabled).toBe(true);
  });

  it('disables a language’s dark input again when its first light image is saved and then removed', async () => {
    const stored: BrandingImageSummary = { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: null };
    const reload = renderReloadable(stored);
    function inputOf(name: string): HTMLInputElement {
      return target.querySelector<HTMLInputElement>(`input[type="file"][name="${name}"]`)!;
    }
    expect(inputOf('locale.fi.dark').disabled).toBe(true);
    chooseFile(inputOf('locale.fi.light'), 'front-fi.png');
    await vi.waitFor(() => expect(inputOf('locale.fi.dark').disabled).toBe(false));
    reload({ ...stored, byLocale: { fi: { url: DARK_URL, urlDark: null } } });
    expect(inputOf('locale.fi.dark').disabled).toBe(false);
    reload(stored);
    expect(inputOf('locale.fi.dark').disabled).toBe(true);
  });

  it('keeps the chosen light file when the data reloads with the same address', async () => {
    const reload = renderReloadable(EMPTY);
    chooseFile(fileInput('light'), 'front.png');
    await vi.waitFor(() => expect(fileInput('dark').disabled).toBe(false));
    const light = fileInput('light');
    reload({ url: null, urlDark: null, byLocale: {}, alt: { en: 'Front' } });
    expect(fileInput('light')).toBe(light);
    expect(target.querySelector('[data-testid="branding-image-file-light"] img[src^="data:"]')).not.toBeNull();
    expect(fileInput('dark').disabled).toBe(false);
  });

  it('shows its save row only once a file is chosen or the alt text differs', async () => {
    const reload = renderReloadable({ url: LIGHT_URL, urlDark: null, byLocale: {}, alt: { en: 'Front' } });
    const { classList } = saveButton().closest('[role="group"]')!;
    const alt = target.querySelector<HTMLInputElement>('[data-testid="branding-image-alt"] input[lang="en"]')!;
    function type(value: string): void {
      alt.value = value;
      alt.dispatchEvent(new Event('input', { bubbles: true }));
      alt.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
    }
    await tick();
    expect(classList).toContain('invisible');
    type('Candidates');
    expect(classList).not.toContain('invisible');
    type('Front');
    expect(classList).toContain('invisible');
    chooseFile(fileInput('dark'), 'dark.png');
    await vi.waitFor(() => expect(classList).not.toContain('invisible'));
    reload({ url: LIGHT_URL, urlDark: null, byLocale: {}, alt: { en: 'Front' } });
    expect(classList).not.toContain('invisible');
  });

  it('gives an empty file input when the stored address changes', async () => {
    const reload = renderReloadable({ url: LIGHT_URL, urlDark: null, byLocale: {}, alt: null });
    chooseFile(fileInput('light'), 'front.png');
    await vi.waitFor(() =>
      expect(target.querySelector('[data-testid="branding-image-file-light"] img[src^="data:"]')).not.toBeNull()
    );
    reload({ url: DARK_URL, urlDark: null, byLocale: {}, alt: null });
    expect(fileInput('light').files).toHaveLength(0);
    expect(target.querySelector(`img[src="${DARK_URL}"]`)).not.toBeNull();
  });

  it('posts the alt text of every locale the project offers, prefilled from the stored alt, and edits it in one multilingual input', () => {
    render('contestantPoster', { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: { fi: 'Kuva' } });
    const hidden = [...target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name^="alt."]')];
    const codes = staticSettings.supportedLocales.map(({ code }) => code);
    expect(hidden.map((input) => input.name).sort()).toEqual(codes.map((code) => `alt.${code}`).sort());
    const alt = target.querySelector('[data-testid="branding-image-alt"]')!;
    expect(alt.querySelectorAll('input[type="text"]').length).toBeGreaterThan(0);
    expect(payloadOf(saveForm())).toEqual({
      slot: 'contestantPoster',
      files: {},
      alt: { ...Object.fromEntries(codes.map((code) => [code, ''])), fi: 'Kuva' },
      expectedVersion: VERSION
    });
  });

  it('shows and posts only the locales the project offers', () => {
    setProjectLocales(['en', 'sv']);
    render('poster', { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: { en: 'Poster', fi: 'Juliste' } });
    const hidden = [...target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name^="alt."]')];
    expect(hidden.map((input) => input.name).sort()).toEqual(['alt.en', 'alt.sv']);
  });

  it('posts the alt text as typed, after a stored alt and after none', () => {
    for (const stored of [{ fi: 'Kuva' }, null]) {
      render('poster', { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: stored });
      const field = target.querySelector<HTMLInputElement>('[data-testid="branding-image-alt"] input[lang="en"]')!;
      field.value = 'Candidates';
      field.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
      expect(posted()['alt.en']).toBe('Candidates');
      unmount(component!);
      component = undefined;
      target.remove();
    }
  });

  it('keeps the alt text being edited when the data reloads with the same stored alt', () => {
    target = document.body.appendChild(document.createElement('div'));
    recorded = recordSend();
    const props = $state({
      imageSlot: 'poster' as ImageSlot,
      current: { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: null } as BrandingImageSummary,
      pending: false,
      version: VERSION,
      send: recorded.send
    });
    component = mount(ImageSlotForm, { target, props });
    flushSync();
    const field = target.querySelector<HTMLInputElement>('[data-testid="branding-image-alt"] input[lang="en"]')!;
    field.value = 'Candidates';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    props.current = { url: LIGHT_URL, urlDark: DARK_URL, byLocale: {}, alt: null };
    flushSync();
    expect(posted()['alt.en']).toBe('Candidates');
  });

  it('previews the stored image whole, each variant in its own scheme', () => {
    render('poster', { url: LIGHT_URL, urlDark: DARK_URL, byLocale: {}, alt: null });
    const light = target.querySelector<HTMLImageElement>(`img[src="${LIGHT_URL}"]`)!;
    const dark = target.querySelector<HTMLImageElement>(`img[src="${DARK_URL}"]`)!;
    expect(light.classList.contains('object-contain')).toBe(true);
    expect(light.closest('[data-theme="light"]')).not.toBeNull();
    expect(dark.closest('[data-theme="dark"]')).not.toBeNull();
  });
});

describe('the admin poster and the share image', () => {
  it.each(['adminPoster', 'shareImage'] as const)(
    '%s posts the alt text of every locale the project offers through the multilingual input',
    async (slot) => {
      render(slot, { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: { en: 'Image' } });
      expect(target.querySelector('[data-testid="branding-image-alt"]')).not.toBeNull();
      const values = posted();
      const codes = staticSettings.supportedLocales.map(({ code }) => code);
      for (const code of codes) expect(Object.hasOwn(values, `alt.${code}`)).toBe(true);
      expect(values['alt.en']).toBe('Image');
      expect(payloadOf(saveForm())).toMatchObject({ slot });
      await expectNoAxeViolations(target);
    }
  );

  it('states the share image with its info line and takes PNG and JPEG only', () => {
    render('shareImage', EMPTY);
    expect(textOf(target)).toContain(`${KEY}.slots.shareImageInfo`);
    expect(fileInput('light').getAttribute('accept')).toBe('image/png,image/jpeg');
  });
});

describe('the logo slot', () => {
  it('also takes SVG, has no alt inputs and says what the mail shows', async () => {
    render('publisherLogo', EMPTY);
    expect(fileInput('light').getAttribute('accept')).toBe('image/png,image/jpeg,image/webp,image/svg+xml');
    expect(target.querySelector('input[name^="alt."]')).toBeNull();
    expect(textOf(target)).toContain(`${KEY}.slots.logoMailInfo`);
    expect(target.querySelector('[data-testid="branding-image-remove-light"]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('asks before removing the light image that the dark one goes with it, then posts the removal', async () => {
    render('publisherLogo', { url: LIGHT_URL, urlDark: DARK_URL, byLocale: {}, alt: null });
    const remove = target.querySelector<HTMLButtonElement>('[data-testid="branding-image-remove-light"]')!;
    expect(remove.getAttribute('aria-label')).toContain(`${KEY}.removeVariant`);
    remove.click();
    flushSync();
    await tick();
    expect(textOf(target)).toContain(`${KEY}.removeLightWithDarkConfirm`);
    target.querySelector<HTMLButtonElement>('[data-testid="branding-image-remove-light-confirm"]')!.click();
    flushSync();
    await tick();
    expect(recorded.sent).toEqual([
      { command: 'removeBrandingImage', payload: { slot: 'publisherLogo', variant: 'light', expectedVersion: VERSION } }
    ]);
  });

  it('asks only about the light image when there is no dark one, and about the dark image for the dark one', async () => {
    render('favicon', { url: LIGHT_URL, urlDark: DARK_URL, byLocale: {}, alt: null });
    target.querySelector<HTMLButtonElement>('[data-testid="branding-image-remove-dark"]')!.click();
    flushSync();
    await tick();
    expect(textOf(target)).toContain(`${KEY}.removeDarkConfirm`);
    unmount(component!);
    component = undefined;
    target.remove();
    render('favicon', { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: null });
    target.querySelector<HTMLButtonElement>('[data-testid="branding-image-remove-light"]')!.click();
    flushSync();
    await tick();
    expect(textOf(target)).toContain(`${KEY}.removeLightConfirm`);
    expect(textOf(target)).not.toContain(`${KEY}.removeLightWithDarkConfirm`);
  });
});

describe('removing the light image of a slot with replacements per locale', () => {
  it.each(['publisherLogo', 'aboutHero'] as const)(
    'of %s asks that every language’s image goes with it',
    async (slot) => {
      render(slot, { ...EMPTY, url: LIGHT_URL, urlDark: DARK_URL, byLocale: { fi: { url: DARK_URL, urlDark: null } } });
      target.querySelector<HTMLButtonElement>('[data-testid="branding-image-remove-light"]')!.click();
      flushSync();
      await tick();
      expect(textOf(target)).toContain(`${KEY}.removeLightWithLocalesConfirm`);
      expect(textOf(target)).not.toContain(`${KEY}.removeLightWithDarkConfirm`);
    }
  );
});

describe('Save', () => {
  it('shows the outcome of the latest save in the sticky row that ends the slot, not as a live region', () => {
    render('favicon', EMPTY, { status: { message: 'Saved.' } });
    const row = target.querySelector('[data-form-save]')!.closest('[role="group"]')!;
    expect(row).toBe(target.querySelector('fieldset')!.lastElementChild);
    expect(row.classList).toContain('sticky');
    const status = target.querySelector('[data-testid="branding-image-status-favicon"]')!;
    expect(row.contains(status)).toBe(true);
    expect(textOf(status)).toContain('Saved.');
    expect(status.hasAttribute('aria-live')).toBe(false);
  });

  it('names the slot and is blocked by a given reason', () => {
    render('favicon', EMPTY, { blockedReasonId: 'invalid-stored' });
    const save = saveButton();
    expect(textOf(save)).toContain(`${KEY}.save`);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(save.getAttribute('aria-describedby')).toContain('invalid-stored');
  });
});

describe('Remove', () => {
  it('is blocked by a given reason, described by it, and a press asks nothing', async () => {
    render(
      'poster',
      { url: LIGHT_URL, urlDark: DARK_URL, byLocale: {}, alt: null },
      { blockedReasonId: 'invalid-stored' }
    );
    for (const variant of ['light', 'dark']) {
      const remove = target.querySelector<HTMLButtonElement>(`[data-testid="branding-image-remove-${variant}"]`)!;
      expect(remove.getAttribute('aria-disabled')).toBe('true');
      expect(remove.getAttribute('aria-describedby')).toContain('invalid-stored');
      remove.click();
      flushSync();
      await tick();
      expect(target.querySelector(`[data-testid="branding-image-remove-${variant}-confirm"]`)).toBeNull();
    }
  });
});

describe('a page hero slot', () => {
  it("takes the posters' types, posts its light, dark and alt fields to savePageHero with its slot", async () => {
    render('aboutHero', { url: LIGHT_URL, urlDark: null, byLocale: {}, alt: { en: 'Our team' } });
    expect(recorded.bound).not.toContain('saveBrandingImage');
    expect(recorded.bound).toContain('savePageHero');
    const form = saveForm();
    for (const variant of ['light', 'dark'] as const) {
      expect(fileInput(variant).getAttribute('accept')).toBe('image/png,image/jpeg,image/webp');
      expect(fileInput(variant).form).toBe(form);
    }
    expect(target.querySelector('[data-testid="branding-image-alt"]')).not.toBeNull();
    expect(payloadOf(form)).toMatchObject({ slot: 'aboutHero', alt: { en: 'Our team' } });
    const hidden = [...target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name^="alt."]')];
    expect(hidden).toHaveLength(staticSettings.supportedLocales.length);
    expect(textOf(target.querySelector('legend'))).toBe('adminApp.branding.pages.slots.aboutHero');
    await expectNoAxeViolations(target);
  });

  it('posts its removals to removePageHero, by the name of the file removed', async () => {
    setProjectLocales(['en', 'fi']);
    render('resultsHero', { url: LIGHT_URL, urlDark: DARK_URL, byLocale: {}, alt: null });
    const removals = [...target.querySelectorAll<HTMLFormElement>('form:not([data-save])')];
    expect(removals.map(payloadOf)).toEqual(
      ['light', 'dark', 'locale.en.light', 'locale.en.dark', 'locale.fi.light', 'locale.fi.dark'].map((variant) => ({
        slot: 'resultsHero',
        variant,
        expectedVersion: VERSION
      }))
    );
    expect(new Set(recorded.bound)).toEqual(new Set(['savePageHero', 'removePageHero']));
  });

  it('shows a note before its inputs, described by the fieldset', async () => {
    render('introHero', EMPTY, { note: 'This page has a video.' });
    const fieldset = target.querySelector('fieldset')!;
    const note = [...fieldset.querySelectorAll('p')].find((p) => textOf(p) === 'This page has a video.');
    expect(note).toBeDefined();
    expect(note!.compareDocumentPosition(fileInput('light')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(describedText(fieldset)).toContain('This page has a video.');
    await expectNoAxeViolations(target);
  });

  it('shows no note without one', () => {
    render('introHero', EMPTY);
    expect(describedText(target.querySelector('fieldset')!)).not.toContain('video');
  });

  it("posts the removal of a language's image to removePageHero with its slot and the file's name", async () => {
    render('aboutHero', { ...EMPTY, url: LIGHT_URL, byLocale: { fi: { url: DARK_URL, urlDark: null } } });
    target.querySelector<HTMLButtonElement>('[data-testid="branding-image-remove-locale-fi-light"]')!.click();
    flushSync();
    await tick();
    target.querySelector<HTMLButtonElement>('[data-testid="branding-image-remove-locale-fi-light-confirm"]')!.click();
    flushSync();
    await tick();
    expect(recorded.sent).toEqual([
      {
        command: 'removePageHero',
        payload: { slot: 'aboutHero', variant: 'locale.fi.light', expectedVersion: VERSION }
      }
    ]);
  });
});

describe('Replacements per locale', () => {
  const SV_URL = 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding/sv.png';
  const SV_DARK_URL = 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding/sv-dark.png';
  const codes = staticSettings.supportedLocales.map(({ code }) => code);

  function localeInput(name: string): HTMLInputElement | null {
    return target.querySelector<HTMLInputElement>(`input[type="file"][name="${name}"]`);
  }

  it('offers a light and a dark input per locale the project offers, bound to the save form, for the logo, every poster and every page hero', () => {
    for (const slot of [...IMAGE_SLOTS, ...PAGE_HERO_SLOTS].filter((each) => each !== 'favicon')) {
      render(slot, { ...EMPTY, url: LIGHT_URL });
      const formId = saveForm().id;
      for (const code of codes) {
        expect(localeInput(`locale.${code}.light`)?.getAttribute('form')).toBe(formId);
        expect(localeInput(`locale.${code}.dark`)?.getAttribute('form')).toBe(formId);
      }
      unmount(component!);
      component = undefined;
      target.remove();
    }
  });

  it('offers inputs only for the locales the project offers', () => {
    setProjectLocales(['en', 'sv']);
    render('poster', { ...EMPTY, url: LIGHT_URL, byLocale: { fi: { url: SV_URL, urlDark: null } } });
    expect(localeInput('locale.sv.light')).not.toBeNull();
    expect(localeInput('locale.fi.light')).toBeNull();
    expect(target.querySelector('[data-testid="branding-image-remove-locale-fi-light"]')).toBeNull();
  });

  it('offers none for the favicon', () => {
    render('favicon', { ...EMPTY, url: LIGHT_URL });
    expect(target.querySelector('[data-testid="branding-image-locales"]')).toBeNull();
    expect(localeInput(`locale.${codes[0]}.light`)).toBeNull();
  });

  it('disables every locale input until the slot has a light image, and says that one comes first', () => {
    render('publisherLogo', EMPTY);
    for (const variant of ['light', 'dark']) {
      const input = localeInput(`locale.${codes[0]}.${variant}`)!;
      expect(input.disabled).toBe(true);
      expect(describedText(input)).toContain(`${KEY}.locale.needsSlotImage`);
      expect(describedText(input)).not.toContain(`${KEY}.locale.needsLocaleImage`);
      expect(describedText(input)).not.toContain(`${KEY}.darkNeedsLight`);
    }
  });

  it("disables a locale's dark input until that locale has a light image, stored or chosen, and names it", async () => {
    render('poster', { ...EMPTY, url: LIGHT_URL });
    const light = localeInput(`locale.${codes[0]}.light`)!;
    const dark = localeInput(`locale.${codes[0]}.dark`)!;
    expect(light.disabled).toBe(false);
    expect(dark.disabled).toBe(true);
    const image = `${KEY}.locale.light${JSON.stringify({ language: `lang.${codes[0]}` })}`;
    expect(describedText(dark)).toContain(`${KEY}.locale.needsLocaleImage${JSON.stringify({ image })}`);
    chooseFile(light, 'locale.png');
    await vi.waitFor(() => expect(dark.disabled).toBe(false));
    expect(describedText(dark)).not.toContain(`${KEY}.locale.needsLocaleImage`);
  });

  it("asks before removing a locale's light image that its dark one goes too, then posts the locale removal", async () => {
    const code = codes.includes('sv') ? 'sv' : codes[0];
    render('publisherLogo', {
      ...EMPTY,
      url: LIGHT_URL,
      byLocale: { [code]: { url: SV_URL, urlDark: SV_DARK_URL } }
    });
    expect(localeInput(`locale.${code}.dark`)?.disabled).toBe(false);
    target.querySelector<HTMLButtonElement>(`[data-testid="branding-image-remove-locale-${code}-light"]`)!.click();
    flushSync();
    await tick();
    expect(textOf(target)).toContain(`${KEY}.locale.removeWithDarkConfirm`);
    target
      .querySelector<HTMLButtonElement>(`[data-testid="branding-image-remove-locale-${code}-light-confirm"]`)!
      .click();
    flushSync();
    await tick();
    expect(recorded.sent).toEqual([
      {
        command: 'removeBrandingImage',
        payload: { slot: 'publisherLogo', variant: `locale.${code}.light`, expectedVersion: VERSION }
      }
    ]);
  });

  it('has no axe violations with a stored replacement', async () => {
    render('poster', { ...EMPTY, url: LIGHT_URL, byLocale: { [codes[0]]: { url: SV_URL, urlDark: null } } });
    target.querySelector<HTMLDetailsElement>('[data-testid="branding-image-locales"]')!.open = true;
    await expectNoAxeViolations(target);
  });
});

describe('the issues of a refused save', () => {
  function uploadOf(testId: string): Element {
    return target.querySelector(`[data-testid="${testId}"] [data-testid="input-image-upload"]`)!;
  }

  it('at the light image of a page hero mark and focus its input', async () => {
    render('aboutHero', EMPTY, {
      issues: [{ path: 'pages.about.hero.image.path', message: 'Expected a light image' }]
    });
    const upload = uploadOf('branding-image-file-light');
    expect(upload.getAttribute('aria-describedby')).toContain('-error');
    expect(target.textContent).toContain('adminApp.branding.errors.imageMissing');
    expect(document.activeElement).toBe(upload);
    await expectNoAxeViolations(target);
  });

  it("at a locale's light image mark its input, open the disclosure and focus it", () => {
    render(
      'poster',
      { ...EMPTY, url: LIGHT_URL },
      { issues: [{ path: 'poster.byLocale.fi.path', message: 'Expected a light image' }] }
    );
    expect(target.textContent).toContain('adminApp.branding.errors.imageMissing');
    expect(target.querySelector<HTMLDetailsElement>('[data-testid="branding-image-locales"]')!.open).toBe(true);
    expect(document.activeElement).toBe(uploadOf('branding-image-file-locale-fi-light'));
  });

  it("at a locale's light image of a page hero mark its input, open the disclosure and focus it", () => {
    render(
      'aboutHero',
      { ...EMPTY, url: LIGHT_URL },
      { issues: [{ path: 'pages.about.hero.image.byLocale.fi.path', message: 'Expected a light image' }] }
    );
    expect(target.querySelector<HTMLDetailsElement>('[data-testid="branding-image-locales"]')!.open).toBe(true);
    expect(document.activeElement).toBe(uploadOf('branding-image-file-locale-fi-light'));
  });

  it('at another slot are listed above Save and mark no field', () => {
    render('poster', EMPTY, { issues: [{ path: 'favicon.path', message: 'Expected string' }] });
    expect(target.textContent).not.toContain('adminApp.branding.errors.');
    expect(target.querySelector('[data-testid="branding-other-issues"]')?.textContent).toContain(
      'favicon.path: Expected string'
    );
  });
});
