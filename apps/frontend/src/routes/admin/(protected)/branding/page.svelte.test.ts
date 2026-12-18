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
    colours: themeFormValues(undefined),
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
    customized: { colours: false, font: false, images: false, partnerLogos: false },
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
  const button = target.querySelector<HTMLButtonElement>(`form[action="${action}"] button[type="submit"]`);
  if (!button) throw new Error(`No Save in ${action}`);
  return button;
}

/** The enhance callback of the first enhanced form matching the selector. */
function enhancedOf(selector: string): Enhanced {
  const found = mocks.enhanced.find(({ form }) => form.isConnected && form.matches(selector));
  if (!found) throw new Error(`No enhanced form matches ${selector}`);
  return found;
}

/** Run a form's enhance callback through to its result, as SvelteKit does on a submit. */
async function deliver(selector: string, result: Record<string, unknown>): Promise<void> {
  const { form, submit } = enhancedOf(selector);
  const action = new URL(`http://localhost/admin/branding${form.getAttribute('action')}`);
  const formData = new FormData(form);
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

  it('shows the three groups, each headed by a focusable h2, with their forms', () => {
    const { target } = render(editorData());
    const headings = [...target.querySelectorAll('h2')];
    expect(headings.map((heading) => textOf(heading))).toEqual([
      `${KEY}.colours.title`,
      `${KEY}.font.title`,
      `${KEY}.images.title`
    ]);
    for (const heading of headings) expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(target.querySelectorAll('form[action="?/saveColours"]').length).toBe(1);
    expect(target.querySelectorAll('form[action="?/saveFont"]').length).toBe(1);
    expect(target.querySelectorAll('form[action="?/saveImage"]').length).toBe(6);
    expect(textOf(target)).toContain(`${KEY}.colours.current.default`);
    expect(textOf(target)).toContain(`${KEY}.font.current.default`);
    expect(textOf(target)).toContain(`${KEY}.images.current.default`);
    expect(byTestId(target, 'branding-reset-colours')).toBeNull();
    expect(byTestId(target, 'branding-status')?.getAttribute('aria-live')).toBe('polite');
  });

  it('has no axe violations with every group customized and an invalid member', async () => {
    const { target } = render(
      editorData({
        customized: { colours: true, font: true, images: true, partnerLogos: false },
        invalidMembers: [{ path: 'favicon', message: 'Expected an object' }]
      })
    );
    await expectNoAxeViolations(target);
  });

  it('offers a Reset for each customized group and says what the font is', () => {
    const { target } = render(
      editorData({
        customized: { colours: true, font: true, images: false, partnerLogos: false },
        font: { source: 'stylesheet', family: 'Inter', style: 'sans', stylesheetUrl: 'https://fonts.example/a.css' }
      })
    );
    expect(byTestId(target, 'branding-reset-colours')).not.toBeNull();
    expect(byTestId(target, 'branding-reset-font')).not.toBeNull();
    expect(byTestId(target, 'branding-reset-images')).toBeNull();
    expect(textOf(target)).toContain(`${KEY}.colours.current.custom`);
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
      saveOf(target, '?/saveColours'),
      ...target.querySelectorAll<HTMLButtonElement>('form[action="?/saveImage"] button[type="submit"]')
    ];
    for (const button of blocked) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('aria-describedby')).toContain(alert.id);
    }
    expect(saveOf(target, '?/saveFont').getAttribute('aria-disabled')).toBeNull();
  });
});

describe('the action results', () => {
  it('announces a save in the status line, reloads the data and leaves focus where it was', async () => {
    const { target } = render(editorData());
    const save = saveOf(target, '?/saveColours');
    save.focus();
    await deliver('form[action="?/saveColours"]', {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'coloursSaved', version: 'v2' }
    });
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
    const status = byTestId(target, 'branding-status')!;
    expect(textOf(status)).toBe(`${KEY}.notices.coloursSaved`);
    expect(status.className).not.toContain('text-error');
    expect(document.activeElement).toBe(save);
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
  ])('shows the refusal %j in the status line as an error', async (result, text) => {
    const { target } = render(editorData());
    await deliver('form[action="?/saveFont"]', result);
    const status = byTestId(target, 'branding-status')!;
    expect(textOf(status)).toBe(text);
    expect(status.className).toContain('text-error');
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

  it('moves focus to the group heading when a Reset hides its button', async () => {
    const customized = editorData({ customized: { colours: true, font: false, images: false, partnerLogos: false } });
    const { target, setData } = render(customized);
    mocks.invalidateAll.mockImplementation(async () => {
      setData(editorData());
      return undefined;
    });
    byTestId(target, 'branding-reset-colours')!.focus();
    await deliver('form[action="?/reset"]', {
      type: 'success',
      status: 200,
      data: { type: 'saved', notice: 'resetColours', version: 'v2' }
    });
    expect(byTestId(target, 'branding-reset-colours')).toBeNull();
    expect(textOf(byTestId(target, 'branding-status'))).toBe(`${KEY}.notices.resetColours`);
    expect(document.activeElement).toBe(target.querySelector('h2'));
  });
});
