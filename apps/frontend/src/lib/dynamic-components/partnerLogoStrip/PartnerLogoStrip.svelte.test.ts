/**
 * `PartnerLogoStrip`, mounted against a fake app context, for the list it renders: the logos in their order, the dark image by `prefers-color-scheme` when there is one, a linked logo opening in a new tab without access to this page, its accessible name from the alt or else from the link's host, a decorative image when the alt is empty, and nothing for no logos.
 *
 * Messages are their keys followed by their parameters.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { PartnerLogo } from '#lib/contexts/app/appCustomization.type.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));

const { PartnerLogoStrip } = await import('./index');

const LINKED: PartnerLogo = {
  id: 'a',
  url: 'https://x/a.svg',
  urlDark: 'https://x/a-dark.svg',
  alt: 'Partner A',
  href: 'https://example.org/a'
};
const LINKED_NO_ALT: PartnerLogo = { id: 'b', url: 'https://x/b.png', alt: '', href: 'https://partner-b.example/x' };
const DECORATIVE: PartnerLogo = { id: 'c', url: 'https://x/c.png', alt: '' };

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function render(logos: Array<PartnerLogo> | undefined, props: Record<string, unknown> = {}): void {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(PartnerLogoStrip, { target, props: { logos, ...props } });
  flushSync();
}

function items(): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>('[data-testid="voter-home-partner-logo"]')];
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('PartnerLogoStrip', () => {
  it('lists the logos in their order in a labelled list', async () => {
    render([LINKED, LINKED_NO_ALT, DECORATIVE]);
    const list = target.querySelector('ul[data-testid="voter-home-partner-logos"]');
    expect(list?.getAttribute('role')).toBe('list');
    expect(list?.getAttribute('aria-label')).toBe('dynamic.frontPage.partnerLogos');
    expect(items().map((item) => item.querySelector('img')?.getAttribute('src'))).toEqual([
      'https://x/a.svg',
      'https://x/b.png',
      'https://x/c.png'
    ]);
    await expectNoAxeViolations(target);
  });

  it('shows the dark image by colour scheme when there is one', () => {
    render([LINKED, DECORATIVE]);
    const [linked, decorative] = items();
    const source = linked.querySelector('picture source');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: dark)');
    expect(source?.getAttribute('srcset')).toBe('https://x/a-dark.svg');
    expect(linked.querySelector('picture img')?.getAttribute('alt')).toBe('Partner A');
    expect(decorative.querySelector('source')).toBeNull();
    expect(decorative.querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('links a logo in a new tab without access to this page, named by its alt', () => {
    render([LINKED]);
    const link = items()[0].querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.org/a');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.hasAttribute('aria-label')).toBe(false);
  });

  it("names a linked logo with no alt by the link's host and keeps its image decorative", () => {
    render([LINKED_NO_ALT]);
    const link = items()[0].querySelector('a');
    expect(link?.getAttribute('aria-label')).toBe('dynamic.frontPage.partnerLink{"host":"partner-b.example"}');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('renders an unlinked logo without a link', () => {
    render([DECORATIVE]);
    expect(items()[0].querySelector('a')).toBeNull();
  });

  it.each([
    ['an empty list', []],
    ['an absent list', undefined]
  ])('renders nothing for %s', (_case, logos) => {
    render(logos);
    expect(target.querySelector('ul')).toBeNull();
  });

  it('merges a given class with its own', () => {
    render([DECORATIVE], { class: 'mt-xl' });
    const list = target.querySelector('ul')!;
    expect(list.className).toContain('mt-xl');
    expect(list.className).toContain('flex-wrap');
  });
});
