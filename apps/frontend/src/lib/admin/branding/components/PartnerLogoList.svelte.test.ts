/**
 * `PartnerLogoList.svelte`: the branding editor's list of partner logos. What its forms post is read through `FormData`, as the browser would submit it.
 *
 * The context's `t` returns its key followed by its parameters.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { BrandingPartnerLogoSummary } from '../brandingAction.type';
import type { PartnerLogoListProps } from './PartnerLogoList.type';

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

const { PartnerLogoList } = await import('./index');

const KEY = 'adminApp.branding.partnerLogos';
const VERSION = '7f2c1d40-0000-4000-8000-000000000021';
const BASE = 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding';

function entry(id: string, overrides: Partial<BrandingPartnerLogoSummary> = {}): BrandingPartnerLogoSummary {
  return {
    id,
    url: `${BASE}/${id}.png`,
    urlDark: null,
    byLocale: {},
    alt: { en: `Partner ${id}` },
    href: null,
    ...overrides
  };
}

const THREE = [
  entry('a', { urlDark: `${BASE}/a-dark.png`, href: 'https://partner-a.example/' }),
  entry('b', { alt: null }),
  entry('c')
];

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
let submissions: Array<{ action: string; values: Record<string, string> }>;

function captureSubmit(event: Event): void {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  submissions.push({
    action: form.getAttribute('action') ?? '',
    values: Object.fromEntries(
      [...new FormData(form)].filter(([, value]) => typeof value === 'string').map(([name, value]) => [name, value])
    ) as Record<string, string>
  });
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  document.removeEventListener('submit', captureSubmit, true);
});

function render(
  entries: Array<BrandingPartnerLogoSummary>,
  props: Partial<PartnerLogoListProps> = {},
  theme: 'light' | 'dark' = 'light'
): void {
  target = document.body.appendChild(document.createElement('div'));
  target.setAttribute('data-theme', theme);
  submissions = [];
  document.addEventListener('submit', captureSubmit, true);
  component = mount(PartnerLogoList, {
    target,
    props: {
      entries,
      version: VERSION,
      submitting: null,
      submit: () => undefined,
      max: 12,
      ...props
    } as PartnerLogoListProps
  });
  flushSync();
}

function items(): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>('[data-testid="branding-partner-logo"]')];
}

function within(item: HTMLElement, testId: string): HTMLElement | null {
  return item.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

async function settle(): Promise<void> {
  flushSync();
  await tick();
}

describe('PartnerLogoList — the entries', () => {
  it('says when there are none, and offers Add', () => {
    render([]);
    expect(textOf(target.querySelector('[data-testid="branding-partner-logos-empty"]'))).toBe(`${KEY}.empty`);
    expect(target.querySelector('[data-testid="branding-partner-logos-list"]')).toBeNull();
    const add = target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-add"]')!;
    expect(add.getAttribute('aria-disabled')).toBeNull();
    expect(add.disabled).toBe(false);
  });

  it('lists the entries in their order, each with its previews, its alt text and its link', () => {
    render(THREE);
    const list = target.querySelector('ol[data-testid="branding-partner-logos-list"]');
    expect(list).not.toBeNull();
    expect(items().map((item) => item.dataset.partnerId)).toEqual(['a', 'b', 'c']);
    const [first, second] = items();
    expect(first.querySelector(`img[src="${BASE}/a.png"]`)?.getAttribute('alt')).toBe('Partner a');
    expect(first.querySelector(`img[src="${BASE}/a-dark.png"]`)?.closest('[data-theme="dark"]')).not.toBeNull();
    expect(textOf(first)).toContain('https://partner-a.example/');
    expect(second.querySelector(`img[src="${BASE}/b.png"]`)?.getAttribute('alt')).toBe('');
    expect(textOf(second)).toContain(`${KEY}.noAlt`);
    expect(textOf(first)).not.toContain(`${KEY}.noAlt`);
  });

  it('offers Move up on all but the first and Move down on all but the last, each named with the position', () => {
    render(THREE);
    const [first, second, third] = items();
    expect(within(first, 'branding-partner-logo-up')).toBeNull();
    expect(within(third, 'branding-partner-logo-down')).toBeNull();
    expect(within(first, 'branding-partner-logo-down')).not.toBeNull();
    expect(within(third, 'branding-partner-logo-up')).not.toBeNull();
    const up = within(second, 'branding-partner-logo-up')!;
    const down = within(second, 'branding-partner-logo-down')!;
    expect(textOf(up)).toContain(`${KEY}.moveUp{"position":2}`);
    expect(textOf(down)).toContain(`${KEY}.moveDown{"position":2}`);
    for (const item of items()) {
      expect(within(item, 'branding-partner-logo-edit')).not.toBeNull();
      expect(within(item, 'branding-partner-logo-remove')).not.toBeNull();
    }
  });

  it('posts a move by its own form with the entry and the direction', () => {
    render(THREE);
    const up = within(items()[1], 'branding-partner-logo-up') as HTMLButtonElement;
    up.click();
    flushSync();
    expect(submissions).toEqual([
      { action: '?/movePartnerLogo', values: { id: 'b', direction: 'up', expectedVersion: VERSION } }
    ]);
  });

  it('removes an entry by its own form, after a confirmation', async () => {
    render(THREE);
    (within(items()[2], 'branding-partner-logo-remove') as HTMLButtonElement).click();
    await settle();
    expect(textOf(items()[2])).toContain(`${KEY}.removeConfirm{"position":3}`);
    (within(items()[2], 'branding-partner-logo-remove-confirm') as HTMLButtonElement).click();
    await settle();
    expect(submissions).toEqual([{ action: '?/removePartnerLogo', values: { id: 'c', expectedVersion: VERSION } }]);
  });
});

describe('PartnerLogoList — the forms', () => {
  it('swaps an entry for its form on Edit, and back on Cancel', async () => {
    render(THREE);
    (within(items()[1], 'branding-partner-logo-edit') as HTMLButtonElement).click();
    await settle();
    const form = within(items()[1], 'branding-partner-logo-form') as HTMLFormElement;
    expect(form).not.toBeNull();
    expect(new FormData(form).get('id')).toBe('b');
    expect(within(items()[1], 'branding-partner-logo-edit')).toBeNull();
    (within(items()[1], 'branding-partner-logo-cancel') as HTMLButtonElement).click();
    await settle();
    expect(within(items()[1], 'branding-partner-logo-form')).toBeNull();
    expect(document.activeElement).toBe(within(items()[1], 'branding-partner-logo-edit'));
  });

  it('opens an empty form at the end on Add, and keeps only one form open', async () => {
    render(THREE);
    (within(items()[0], 'branding-partner-logo-edit') as HTMLButtonElement).click();
    await settle();
    target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-add"]')!.click();
    await settle();
    const forms = [...target.querySelectorAll<HTMLFormElement>('[data-testid="branding-partner-logo-form"]')];
    expect(forms).toHaveLength(1);
    expect(new FormData(forms[0]).get('id')).toBeNull();
    expect(items().every((item) => !item.contains(forms[0]))).toBe(true);
  });

  it('disables Add at the limit, with the reason shown', () => {
    render(THREE, { max: 3 });
    const add = target.querySelector<HTMLButtonElement>('[data-testid="branding-partner-logo-add"]')!;
    expect(add.getAttribute('aria-disabled')).toBe('true');
    const reason = document.getElementById(add.getAttribute('aria-describedby')!.split(' ')[0])!;
    expect(textOf(reason)).toBe(`${KEY}.limitReached{"max":3}`);
  });

  it('shows only the moving entry’s buttons busy', () => {
    render(THREE, { submitting: 'movePartnerLogo:b' });
    expect(within(items()[1], 'branding-partner-logo-up')?.closest('form')?.getAttribute('aria-busy')).toBe('true');
    expect(within(items()[0], 'branding-partner-logo-down')?.closest('form')?.getAttribute('aria-busy')).toBeNull();
  });
});

describe('PartnerLogoList — accessibility', () => {
  it.each([
    ['light', 0],
    ['dark', 0],
    ['light', 1],
    ['dark', 1],
    ['light', 3],
    ['dark', 3]
  ] as const)('passes axe in the %s scheme with %i entries', async (theme, count) => {
    render(THREE.slice(0, count), {}, theme);
    await expectNoAxeViolations(target);
  });
});
