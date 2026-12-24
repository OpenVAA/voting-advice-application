/**
 * The branding page, mounted with its groups: the forbidden and load-failed states, the invalid stored member that blocks the groups it lies outside of, and what the page does with each action result, driven through the enhance callback each form is given.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { themeFormValues } from '#lib/admin/branding/themeForm.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

/** The timeout of a test that runs axe over the whole editor, whose every group and slot is mounted: the scan takes over two seconds alone and more under the parallel unit run. */
const AXE_TIMEOUT_MS = 20_000;

const context = {
  t,
  getRoute: { current: () => '/admin' },
  get locale() {
    return 'en';
  }
};

type Enhanced = { form: HTMLFormElement; submit: (input: unknown) => unknown };

const mocks = vi.hoisted(() => ({
  invalidateAll: vi.fn(async () => undefined),
  applyAction: vi.fn(),
  /** The enhance callback of each enhanced form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ ...context, locales: ['en', 'fi', 'sv'], darkMode: false })
}));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: mocks.invalidateAll }));
vi.mock('$app/forms', () => ({
  applyAction: mocks.applyAction,
  enhance: (form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.enhanced.push({ form, submit });
    return { destroy: () => undefined };
  }
}));

const Page = (await import('./+page.svelte')).default;

const KEY = 'adminApp.branding';
const VERSION = '7f2c1d40-0000-4000-8000-000000000010';
const EMPTY_IMAGE = { url: null, urlDark: null, alt: null };
const EMPTY_HERO = { ...EMPTY_IMAGE, heroType: undefined };
const HERO_SLOTS = ['aboutHero', 'infoHero', 'privacyHero', 'introHero', 'resultsHero'];

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.enhanced.length = 0;
  mocks.invalidateAll.mockReset();
  mocks.invalidateAll.mockImplementation(async () => undefined);
});

function editorData(overrides: Record<string, unknown> = {}) {
  return {
    mayEdit: true,
    loadFailed: false,
    version: VERSION,
    colors: themeFormValues(undefined),
    font: null,
    images: {
      publisherLogo: EMPTY_IMAGE,
      favicon: EMPTY_IMAGE,
      poster: EMPTY_IMAGE,
      contestantPoster: EMPTY_IMAGE,
      adminPoster: EMPTY_IMAGE,
      shareImage: EMPTY_IMAGE
    },
    partnerLogos: [],
    pageHeroes: {
      aboutHero: EMPTY_HERO,
      infoHero: EMPTY_HERO,
      privacyHero: EMPTY_HERO,
      introHero: EMPTY_HERO,
      resultsHero: EMPTY_HERO
    },
    customized: { colors: false, font: false, images: false, partnerLogos: false, pages: false },
    invalidMembers: [],
    ...overrides
  };
}

function render(data: Record<string, unknown>): {
  target: HTMLElement;
  setData: (next: Record<string, unknown>) => void;
} {
  const target = document.body.appendChild(document.createElement('div'));
  const props = $state({ data });
  const mounted = mount(Page as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return {
    target,
    setData: (next) => {
      props.data = next;
      flushSync();
    }
  };
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function saveOf(target: HTMLElement, action: string): HTMLButtonElement {
  const form = target.querySelector<HTMLFormElement>(`form[action="${action}"]`);
  if (!form) throw new Error(`No form posts to ${action}`);
  return saveOfForm(form);
}

/** The Save that submits a form, inside it or tied to it by its id. */
function saveOfForm(form: HTMLFormElement): HTMLButtonElement {
  const button = [...form.elements].find(
    (element): element is HTMLButtonElement => element instanceof HTMLButtonElement && element.type === 'submit'
  );
  if (!button) throw new Error('No Save submits the form');
  return button;
}

/** The enhance callback of the first enhanced form matching the selector. */
function enhancedOf(selector: string): Enhanced {
  const found = mocks.enhanced.find(({ form }) => form.isConnected && form.matches(selector));
  if (!found) throw new Error(`No enhanced form matches ${selector}`);
  return found;
}

/** The enhance callback of a form. */
function enhancedFor(form: HTMLFormElement): Enhanced {
  const found = mocks.enhanced.find((each) => each.form === form);
  if (!found) throw new Error('The form is not enhanced');
  return found;
}

/** Run a form's enhance callback through to its result, as SvelteKit does on a submit. */
async function deliver(
  selector: string | HTMLFormElement,
  result: Record<string, unknown>,
  posted?: FormData
): Promise<void> {
  const { form, submit } = typeof selector === 'string' ? enhancedOf(selector) : enhancedFor(selector);
  const action = new URL(`http://localhost/admin/branding${form.getAttribute('action')}`);
  const formData = posted ?? new FormData(form);
  const after = (await submit({
    action,
    formData,
    formElement: form,
    controller: new AbortController(),
    submitter: null,
    cancel: () => undefined
  })) as (input: unknown) => Promise<void>;
  await after({ action, formData, formElement: form, result, update: async () => undefined });
  flushSync();
  await tick();
}

describe('the page states', () => {
  it('shows a caller without the permission the forbidden notice and no form', () => {
    const { target } = render({ mayEdit: false, loadFailed: false });
    expect(textOf(byTestId(target, 'branding-forbidden'))).toBe(`${KEY}.refusals.forbidden`);
    expect(byTestId(target, 'branding-forbidden')?.getAttribute('role')).toBe('alert');
    expect(target.querySelector('form')).toBeNull();
  });

  it('says when the settings could not be loaded and shows no group', () => {
    const { target } = render({ mayEdit: true, loadFailed: true });
    expect(textOf(byTestId(target, 'branding-load-failed'))).toBe(`${KEY}.loadFailed`);
    expect(target.querySelector('form')).toBeNull();
    expect(target.querySelector('h2')).toBeNull();
  });

  it('shows the five groups, each headed by a focusable h2, with their forms', () => {
    const { target } = render(editorData());
    const headings = [...target.querySelectorAll('h2')];
    expect(headings.map((heading) => textOf(heading))).toEqual([
      `${KEY}.colors.title`,
      `${KEY}.font.title`,
      `${KEY}.images.title`,
      `${KEY}.pages.title`,
      `${KEY}.partnerLogos.title`
    ]);
    for (const heading of headings) expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(target.querySelectorAll('form[action="?/saveColors"]').length).toBe(1);
    expect(target.querySelectorAll('form[action="?/saveFont"]').length).toBe(1);
    expect(target.querySelectorAll('form[action="?/saveImage"]').length).toBe(6);
    expect(textOf(target)).toContain(`${KEY}.colors.current.default`);
    expect(textOf(target)).toContain(`${KEY}.font.current.default`);
    expect(textOf(target)).toContain(`${KEY}.images.current.default`);
    expect(byTestId(target, 'branding-reset-colors')).toBeNull();
    expect(byTestId(target, 'branding-status')?.getAttribute('aria-live')).toBe('polite');
  });

  it(
    'has no axe violations with every group customized and an invalid member',
    { timeout: AXE_TIMEOUT_MS },
    async () => {
      const { target } = render(
        editorData({
          customized: { colors: true, font: true, images: true, partnerLogos: false },
          invalidMembers: [{ path: 'favicon', message: 'Expected an object' }]
        })
      );
      await expectNoAxeViolations(target);
    }
  );

  it('offers a Reset for each customized group and says what the font is', () => {
    const { target } = render(
      editorData({
        customized: { colors: true, font: true, images: false, partnerLogos: false },
        font: { source: 'stylesheet', family: 'Inter', style: 'sans', stylesheetUrl: 'https://fonts.example/a.css' }
      })
    );
    expect(byTestId(target, 'branding-reset-colors')).not.toBeNull();
    expect(byTestId(target, 'branding-reset-font')).not.toBeNull();
    expect(byTestId(target, 'branding-reset-images')).toBeNull();
    expect(textOf(target)).toContain(`${KEY}.colors.current.custom`);
    expect(textOf(target)).toContain(`${KEY}.font.current.stylesheet{"family":"Inter","host":"fonts.example"}`);
  });

  it('blocks every Save outside the group of an invalid stored member, described by the alert that names it', () => {
    const { target } = render(editorData({ invalidMembers: [{ path: 'font.faces', message: 'Expected an array' }] }));
    const alert = byTestId(target, 'branding-invalid-stored')!;
    expect(alert.getAttribute('role')).toBe('alert');
    expect(textOf(alert)).toContain(
      `${KEY}.refusals.invalidMember{"member":"font.faces","problem":"Expected an array"}`
    );
    const blocked = [
      saveOf(target, '?/saveColors'),
      ...[...target.querySelectorAll<HTMLFormElement>('form[action="?/saveImage"]')].map(saveOfForm)
    ];
    for (const button of blocked) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('aria-describedby')).toContain(alert.id);
    }
    expect(saveOf(target, '?/saveFont').getAttribute('aria-disabled')).toBeNull();
  });

  it('blocks the Reset of every group but that of an invalid stored member, and a press opens no dialog', () => {
    const { target } = render(
      editorData({
        customized: { colors: true, font: true, images: false, partnerLogos: false, pages: false },
        invalidMembers: [{ path: 'font.faces', message: 'Expected an array' }]
      })
    );
    const reset = byTestId(target, 'branding-reset-colors')!;
    expect(reset.getAttribute('aria-disabled')).toBe('true');
    expect(reset.getAttribute('aria-describedby')).toContain(byTestId(target, 'branding-invalid-stored')!.id);
    reset.click();
    flushSync();
    expect(document.querySelector('dialog[open]')).toBeNull();
    expect(byTestId(target, 'branding-reset-font')!.getAttribute('aria-disabled')).toBeNull();
  });
});

describe('the action results', () => {
  it('announces a save, shows it above the same Save, reloads the data and leaves focus where it was', async () => {
    const { target } = render(editorData());
    const save = saveOf(target, '?/saveColors');
    save.focus();
    await deliver('form[action="?/saveColors"]', {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'colorsSaved', version: 'v2' }
    });
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
    expect(textOf(byTestId(target, 'branding-status'))).toBe(`${KEY}.notices.colorsSaved`);
    const shown = byTestId(target, 'branding-colors-save-status')!;
    expect(textOf(shown)).toContain(`${KEY}.notices.colorsSaved`);
    expect(save.closest('[role="group"]')!.contains(shown)).toBe(true);
    expect(shown.querySelector('.border-success')).not.toBeNull();
    expect(shown.querySelector('.border-error')).toBeNull();
    expect(document.activeElement).toBe(save);
  });

  it('shows the result of a page hero save at its own slot alone, and gives a lost focus to its Save', async () => {
    const { target } = render(editorData());
    const form = byTestId(target, 'branding-image-form-resultsHero') as HTMLFormElement;
    (document.activeElement as HTMLElement | null)?.blur();
    await deliver(form, {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'pageHeroSaved', version: 'v2' }
    });
    const notice = `${KEY}.notices.pageHeroSaved{"slot":"${KEY}.pages.slots.resultsHero"}`;
    const showing = [...target.querySelectorAll<HTMLElement>('[data-testid^="branding-image-status-"]')].filter(
      (each) => textOf(each) !== ''
    );
    expect(showing.map((each) => each.dataset.testid)).toEqual(['branding-image-status-resultsHero']);
    expect(textOf(showing[0])).toContain(notice);
    expect(document.activeElement).toBe(saveOfForm(form));
  });

  it('shows the result of an image removal at its slot, and gives the focus to its Save when the Remove is gone', async () => {
    const { target } = render(editorData());
    const slot = byTestId(target, 'branding-image-slot-favicon')!;
    (document.activeElement as HTMLElement | null)?.blur();
    await deliver(slot.querySelector<HTMLFormElement>('form[action="?/removeImage"]')!, {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'imageRemoved', version: 'v2' }
    });
    expect(textOf(byTestId(target, 'branding-image-status-favicon'))).toContain(`${KEY}.notices.imageRemoved`);
    expect(document.activeElement).toBe(saveOfForm(byTestId(target, 'branding-image-form-favicon') as HTMLFormElement));
  });

  it('names the slot of a saved image', async () => {
    const { target } = render(editorData());
    await deliver('form[action="?/saveImage"]', {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'imageSaved', version: 'v2' }
    });
    expect(textOf(byTestId(target, 'branding-status'))).toBe(
      `${KEY}.notices.imageSaved{"slot":"${KEY}.images.slots.logo"}`
    );
  });

  it('names the link preview image when it is saved', async () => {
    const { target } = render(editorData());
    await deliver('[data-testid="branding-image-form-shareImage"]', {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'imageSaved', version: 'v2' }
    });
    expect(textOf(byTestId(target, 'branding-status'))).toBe(
      `${KEY}.notices.imageSaved{"slot":"${KEY}.images.slots.shareImage"}`
    );
  });

  it('reloads before showing a changed refusal, then moves focus to the changed alert', async () => {
    const { target } = render(editorData());
    let alertWhenReloaded: HTMLElement | null | undefined;
    mocks.invalidateAll.mockImplementation(async () => {
      alertWhenReloaded = byTestId(target, 'branding-changed');
      return undefined;
    });
    await deliver('form[action="?/saveFont"]', { type: 'failure', status: 409, data: { type: 'changed' } });
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
    expect(alertWhenReloaded).toBeNull();
    const alert = byTestId(target, 'branding-changed')!;
    expect(alert.getAttribute('role')).toBe('alert');
    expect(textOf(alert)).toBe(`${KEY}.changed`);
    expect(document.activeElement).toBe(alert);
  });

  it.each([
    [{ type: 'failure', status: 400, data: { type: 'contrast', failures: [] } }, `${KEY}.refusals.contrast`],
    [{ type: 'failure', status: 400, data: { type: 'invalid' } }, `${KEY}.refusals.invalid`],
    [{ type: 'failure', status: 403, data: { type: 'forbidden' } }, `${KEY}.refusals.forbidden`],
    [{ type: 'failure', status: 400, data: { type: 'file', reason: 'fontWeights' } }, `${KEY}.refusals.fontWeights`],
    [
      { type: 'failure', status: 400, data: { type: 'file', reason: 'stylesheetUrl' } },
      `${KEY}.refusals.stylesheetUrl`
    ],
    [{ type: 'failure', status: 500, data: { type: 'error' } }, `${KEY}.refusals.failure`],
    [{ type: 'error', status: 413, error: new Error('Payload too large') }, `${KEY}.refusals.tooLarge`],
    [{ type: 'error', status: 500, error: new Error('Down') }, `${KEY}.refusals.failure`]
  ])('announces the refusal %j and shows it above the same Save as an error', async (result, text) => {
    const { target } = render(editorData());
    await deliver('form[action="?/saveFont"]', result);
    expect(textOf(byTestId(target, 'branding-status'))).toBe(text);
    const shown = byTestId(target, 'branding-font-save-status')!;
    expect(textOf(shown)).toContain(text);
    expect(shown.querySelector('.border-error')).not.toBeNull();
    expect(document.activeElement).toBe(saveOf(target, '?/saveFont'));
    expect(mocks.invalidateAll).not.toHaveBeenCalled();
  });

  it('names a refused image file with its types', async () => {
    const { target } = render(editorData());
    await deliver('form[action="?/saveImage"]', {
      type: 'failure',
      status: 400,
      data: { type: 'file', reason: 'fileType', file: 'light', slot: 'favicon' }
    });
    expect(textOf(byTestId(target, 'branding-status'))).toContain(`${KEY}.refusals.fileType`);
    expect(textOf(byTestId(target, 'branding-status'))).toContain('PNG, JPEG, WebP, or SVG');
  });

  it('names the SVG limit when an oversized SVG logo is refused', async () => {
    const { target } = render(editorData());
    const form = byTestId(target, 'branding-image-form-publisherLogo') as HTMLFormElement;
    const posted = new FormData(form);
    posted.set('light', new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));
    await deliver(
      form,
      {
        type: 'failure',
        status: 400,
        data: { type: 'file', reason: 'fileSize', file: 'light', slot: 'publisherLogo' }
      },
      posted
    );
    expect(textOf(byTestId(target, 'branding-status'))).toContain('256 kB');
  });

  it('asks before a Reset in a dialog, which submits the group’s reset form when confirmed', () => {
    const { target } = render(
      editorData({ customized: { colors: true, font: false, images: false, partnerLogos: false } })
    );
    const form = target.querySelector<HTMLFormElement>('form[action="?/reset"]')!;
    const requestSubmit = vi.spyOn(form, 'requestSubmit').mockImplementation(() => undefined);
    expect(document.querySelector('dialog[open]')).toBeNull();

    byTestId(target, 'branding-reset-colors')!.click();
    flushSync();
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')!;
    expect(textOf(dialog)).toContain(`${KEY}.colors.resetConfirm`);
    expect(requestSubmit).not.toHaveBeenCalled();

    const confirm = [...dialog.querySelectorAll('button')].find((button) =>
      textOf(button).includes(`${KEY}.colors.resetConfirmLabel`)
    )!;
    confirm.click();
    flushSync();
    expect(requestSubmit).toHaveBeenCalledTimes(1);
  });

  it('moves focus to the group heading when a Reset hides its button', async () => {
    const customized = editorData({ customized: { colors: true, font: false, images: false, partnerLogos: false } });
    const { target, setData } = render(customized);
    mocks.invalidateAll.mockImplementation(async () => {
      setData(editorData());
      return undefined;
    });
    byTestId(target, 'branding-reset-colors')!.focus();
    await deliver('form[action="?/reset"]', {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'resetColors', version: 'v2' }
    });
    expect(byTestId(target, 'branding-reset-colors')).toBeNull();
    expect(textOf(byTestId(target, 'branding-status'))).toBe(`${KEY}.notices.resetColors`);
    expect(textOf(byTestId(target, 'branding-colors-head-status'))).toContain(`${KEY}.notices.resetColors`);
    expect(document.activeElement).toBe(target.querySelector('h2'));
  });
});

const BASE = 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding';

function partner(id: string) {
  return { id, url: `${BASE}/${id}.png`, urlDark: null, byLocale: {}, alt: { en: `Partner ${id}` }, href: null };
}

const PARTNERS = [partner('a'), partner('b'), partner('c')];

function withPartners(entries: Array<ReturnType<typeof partner>>, overrides: Record<string, unknown> = {}) {
  return editorData({
    partnerLogos: entries,
    customized: { colors: false, font: false, images: false, partnerLogos: entries.length > 0 },
    ...overrides
  });
}

function partnerItem(target: HTMLElement, id: string): HTMLElement {
  const item = target.querySelector<HTMLElement>(`[data-partner-id="${id}"]`);
  if (!item) throw new Error(`No partner logo ${id}`);
  return item;
}

function moveForm(target: HTMLElement, id: string, direction: 'up' | 'down'): HTMLFormElement {
  return partnerItem(target, id)
    .querySelector<HTMLElement>(`[data-testid="branding-partner-logo-${direction}"]`)!
    .closest('form')!;
}

function openAddForm(target: HTMLElement): HTMLFormElement {
  byTestId(target, 'branding-partner-logo-add')!.click();
  flushSync();
  return byTestId(target, 'branding-partner-logo-form') as HTMLFormElement;
}

describe('the content pages group', () => {
  it('follows the images and precedes the partner logos, with five page hero slots in order', () => {
    const { target } = render(editorData());
    const pages = byTestId(target, 'branding-pages')!;
    const images = byTestId(target, 'branding-images')!;
    const partners = byTestId(target, 'branding-partner-logos')!;
    expect(images.compareDocumentPosition(pages) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pages.compareDocumentPosition(partners) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pages.getAttribute('aria-labelledby')).toBe(pages.querySelector('h2')?.id);
    expect(textOf(pages)).toContain(`${KEY}.pages.intro`);
    expect(textOf(byTestId(pages, 'branding-pages-state'))).toBe(`${KEY}.pages.current.default`);
    const slots = [...pages.querySelectorAll('fieldset[data-testid^="branding-image-slot-"]')];
    expect(slots.map((slot) => slot.getAttribute('data-testid'))).toEqual(
      HERO_SLOTS.map((slot) => `branding-image-slot-${slot}`)
    );
    expect(pages.querySelectorAll('form[action="?/savePageHero"]').length).toBe(5);
    expect(byTestId(target, 'branding-reset-pages')).toBeNull();
  });

  it('notes a hero set to a video, the emoji or none, and none for an image or no hero', () => {
    const { target } = render(
      editorData({
        pageHeroes: {
          aboutHero: { ...EMPTY_IMAGE, heroType: 'video' },
          infoHero: { ...EMPTY_IMAGE, heroType: 'emoji' },
          privacyHero: { ...EMPTY_IMAGE, heroType: 'none' },
          introHero: { url: 'http://x/i.png', urlDark: null, alt: null, heroType: 'image' },
          resultsHero: EMPTY_HERO
        }
      })
    );
    function noteOf(slot: string): string {
      return textOf(
        target.querySelector(`[data-testid="branding-image-slot-${slot}"] [data-testid="branding-image-note"]`)
      );
    }
    expect(noteOf('aboutHero')).toBe(`${KEY}.pages.heroType{"type":"${KEY}.pages.heroTypes.video"}`);
    expect(noteOf('infoHero')).toBe(`${KEY}.pages.heroType{"type":"${KEY}.pages.heroTypes.emoji"}`);
    expect(noteOf('privacyHero')).toBe(`${KEY}.pages.heroType{"type":"${KEY}.pages.heroTypes.none"}`);
    expect(noteOf('introHero')).toBe('');
    expect(noteOf('resultsHero')).toBe('');
  });

  it('offers a Reset of the pages when customized, asking with its confirmation', () => {
    const { target } = render(
      editorData({ customized: { colors: false, font: false, images: false, partnerLogos: false, pages: true } })
    );
    expect(textOf(byTestId(target, 'branding-pages-state'))).toBe(`${KEY}.pages.current.custom`);
    expect(textOf(byTestId(target, 'branding-reset-pages'))).toContain(`${KEY}.pages.reset`);
    expect(new FormData(target.querySelector<HTMLFormElement>('form[action="?/reset"]')!).get('group')).toBe('pages');
  });

  it('names the slot of a saved page hero', async () => {
    const { target } = render(editorData());
    await deliver('[data-testid="branding-image-form-resultsHero"]', {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'pageHeroSaved', version: 'v2' }
    });
    expect(textOf(byTestId(target, 'branding-status'))).toBe(
      `${KEY}.notices.pageHeroSaved{"slot":"${KEY}.pages.slots.resultsHero"}`
    );
  });

  it("names a refused page hero file with the posters' types", async () => {
    const { target } = render(editorData());
    await deliver('[data-testid="branding-image-form-aboutHero"]', {
      type: 'failure',
      status: 400,
      data: { type: 'file', reason: 'fileType', file: 'light', slot: 'aboutHero' }
    });
    expect(textOf(byTestId(target, 'branding-status'))).toContain('PNG, JPEG, or WebP');
  });

  it('has no axe violations with the group customized and a note', async () => {
    const { target } = render(
      editorData({
        customized: { colors: false, font: false, images: false, partnerLogos: false, pages: true },
        pageHeroes: {
          aboutHero: { ...EMPTY_IMAGE, heroType: 'video' },
          infoHero: EMPTY_HERO,
          privacyHero: EMPTY_HERO,
          introHero: EMPTY_HERO,
          resultsHero: EMPTY_HERO
        }
      })
    );
    await expectNoAxeViolations(byTestId(target, 'branding-pages')!);
  });
});

describe('the partner logos group', () => {
  it('follows the content pages, says there are none and offers no Reset', () => {
    const { target } = render(editorData());
    const sections = [...target.querySelectorAll('section')].map((section) => section.dataset.testid);
    expect(sections).toEqual([
      'branding-colors',
      'branding-font',
      'branding-images',
      'branding-pages',
      'branding-partner-logos'
    ]);
    expect(textOf(byTestId(target, 'branding-partnerLogos-state'))).toBe(`${KEY}.partnerLogos.current.default`);
    expect(byTestId(target, 'branding-reset-partnerLogos')).toBeNull();
    expect(byTestId(target, 'branding-partner-logos-empty')).not.toBeNull();
  });

  it('lists three entries, counts them and offers a Reset', async () => {
    const { target } = render(withPartners(PARTNERS));
    expect(
      [...target.querySelectorAll<HTMLElement>('[data-testid="branding-partner-logo"]')].map(
        (li) => li.dataset.partnerId
      )
    ).toEqual(['a', 'b', 'c']);
    expect(textOf(byTestId(target, 'branding-partnerLogos-state'))).toBe(
      `${KEY}.partnerLogos.current.custom{"count":3}`
    );
    expect(byTestId(target, 'branding-reset-partnerLogos')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it.each([
    ['savePartnerLogo', 'partnerLogoSaved'],
    ['movePartnerLogo', 'partnerLogoMoved'],
    ['removePartnerLogo', 'partnerLogoRemoved'],
    ['reset', 'resetPartnerLogos']
  ] as const)('announces a landed %s with its notice', async (action, notice) => {
    const { target } = render(withPartners(PARTNERS));
    let form: HTMLFormElement;
    if (action === 'savePartnerLogo') form = openAddForm(target);
    else if (action === 'movePartnerLogo') form = moveForm(target, 'b', 'up');
    else if (action === 'removePartnerLogo')
      form = partnerItem(target, 'b').querySelector<HTMLFormElement>('form[action="?/removePartnerLogo"]')!;
    else
      form = [...target.querySelectorAll<HTMLFormElement>('form[action="?/reset"]')].find(
        (each) => new FormData(each).get('group') === 'partnerLogos'
      )!;
    await deliver(form, { type: 'success', status: 200, data: { type: 'saved', notice, version: 'v2' } });
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
    expect(textOf(byTestId(target, 'branding-status'))).toBe(`${KEY}.notices.${notice}`);
    const shown =
      action === 'movePartnerLogo'
        ? byTestId(partnerItem(target, 'b'), 'branding-partner-logo-status')
        : byTestId(target, 'branding-partnerLogos-head-status');
    expect(textOf(shown)).toContain(`${KEY}.notices.${notice}`);
  });

  it('shows a refused save above the Save of the open form', async () => {
    const { target } = render(withPartners(PARTNERS));
    const form = openAddForm(target);
    await deliver(form, { type: 'failure', status: 400, data: { type: 'invalid' } });
    expect(textOf(byTestId(target, 'branding-partner-logo-save-status'))).toContain(`${KEY}.refusals.invalid`);
    expect(byTestId(target, 'branding-partnerLogos-head-status')).toBeNull();
  });

  it('closes the open form once a save lands', async () => {
    const { target } = render(withPartners(PARTNERS));
    const form = openAddForm(target);
    await deliver(form, {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'partnerLogoSaved', version: 'v2' }
    });
    expect(byTestId(target, 'branding-partner-logo-form')).toBeNull();
  });

  it('marks only the moving entry busy while its move is in progress', async () => {
    const { target } = render(withPartners(PARTNERS));
    const form = moveForm(target, 'b', 'up');
    const action = new URL(`http://localhost/admin/branding${form.getAttribute('action')}`);
    await enhancedFor(form).submit({
      action,
      formData: new FormData(form),
      formElement: form,
      controller: new AbortController(),
      submitter: null,
      cancel: () => undefined
    });
    flushSync();
    expect(moveForm(target, 'b', 'down').getAttribute('aria-busy')).toBe('true');
    expect(moveForm(target, 'a', 'down').getAttribute('aria-busy')).toBeNull();
  });

  it('names a refused partner file by its label and states the partner limit', async () => {
    const { target } = render(withPartners(PARTNERS));
    const form = openAddForm(target);
    await deliver(form, {
      type: 'failure',
      status: 400,
      data: { type: 'file', reason: 'fileSize', file: 'locale.fi.light' }
    });
    const status = textOf(byTestId(target, 'branding-status'));
    expect(status).toContain(`${KEY}.refusals.fileSize`);
    expect(status).toContain(`${KEY}.partnerLogos.localeLight{\\"language\\":\\"lang.fi\\"}`);
    expect(status).toContain('512 kB');
  });

  it('states the SVG limit for a refused SVG and the partner types for a refused type', async () => {
    const { target } = render(withPartners(PARTNERS));
    const form = openAddForm(target);
    const posted = new FormData(form);
    posted.set('light', new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));
    await deliver(
      form,
      { type: 'failure', status: 400, data: { type: 'file', reason: 'fileSize', file: 'light' } },
      posted
    );
    expect(textOf(byTestId(target, 'branding-status'))).toContain('logo.svg');
    expect(textOf(byTestId(target, 'branding-status'))).toContain('128 kB');
    await deliver(form, {
      type: 'failure',
      status: 400,
      data: { type: 'file', reason: 'fileType', file: 'dark', entry: 'a' }
    });
    expect(textOf(byTestId(target, 'branding-status'))).toContain('PNG, JPEG, WebP, or SVG');
  });

  it('keeps focus on the moved entry’s same button, or on its other move button at an end', async () => {
    const { target, setData } = render(withPartners(PARTNERS));
    mocks.invalidateAll.mockImplementation(async () => {
      setData(withPartners([partner('b'), partner('a'), partner('c')]));
      return undefined;
    });
    const down = partnerItem(target, 'a').querySelector<HTMLElement>('[data-testid="branding-partner-logo-down"]')!;
    down.focus();
    await deliver(moveForm(target, 'a', 'down'), {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'partnerLogoMoved', version: 'v2' }
    });
    expect(document.activeElement).toBe(
      partnerItem(target, 'a').querySelector('[data-testid="branding-partner-logo-down"]')
    );

    mocks.invalidateAll.mockImplementation(async () => {
      setData(withPartners([partner('a'), partner('b'), partner('c')]));
      return undefined;
    });
    await deliver(moveForm(target, 'a', 'up'), {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'partnerLogoMoved', version: 'v3' }
    });
    expect(partnerItem(target, 'a').querySelector('[data-testid="branding-partner-logo-up"]')).toBeNull();
    expect(document.activeElement).toBe(
      partnerItem(target, 'a').querySelector('[data-testid="branding-partner-logo-down"]')
    );
  });

  it('moves focus to the group heading when a removal removes the focused entry', async () => {
    const { target, setData } = render(withPartners(PARTNERS));
    mocks.invalidateAll.mockImplementation(async () => {
      setData(withPartners([partner('a'), partner('c')]));
      return undefined;
    });
    partnerItem(target, 'b').querySelector<HTMLElement>('[data-testid="branding-partner-logo-remove"]')!.focus();
    await deliver(partnerItem(target, 'b').querySelector<HTMLFormElement>('form[action="?/removePartnerLogo"]')!, {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'partnerLogoRemoved', version: 'v2' }
    });
    expect(document.activeElement).toBe(byTestId(target, 'branding-partner-logos')!.querySelector('h2'));
  });

  it('blocks the partner logo controls while an invalid member lies outside them', () => {
    const { target } = render(
      withPartners(PARTNERS, { invalidMembers: [{ path: 'favicon', message: 'Expected an object' }] })
    );
    const alert = byTestId(target, 'branding-invalid-stored')!;
    const up = partnerItem(target, 'b').querySelector('[data-testid="branding-partner-logo-up"]')!;
    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(up.getAttribute('aria-describedby')).toContain(alert.id);
    openAddForm(target);
    const save = byTestId(target, 'branding-partner-logo-save')!;
    expect(save.getAttribute('aria-disabled')).toBe('true');
  });

  it('blocks the other groups, not its own, while a partner logo is invalid', () => {
    const { target } = render(
      withPartners(PARTNERS, { invalidMembers: [{ path: 'partnerLogos.0.href', message: 'Invalid URL' }] })
    );
    expect(saveOf(target, '?/saveColors').getAttribute('aria-disabled')).toBe('true');
    const up = partnerItem(target, 'b').querySelector('[data-testid="branding-partner-logo-up"]')!;
    expect(up.getAttribute('aria-disabled')).toBeNull();
  });
});
