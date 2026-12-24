/**
 * `PageHero` renders a content page's emoji or image hero in a figure; an image without alt text is decorative.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));

const { PageHero } = await import('./index');

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
});

function render(hero: ResolvedPageHero | undefined): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(PageHero, { target, props: { hero, emoji: '🚀', 'data-testid': 'hero' } });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return target;
}

describe('PageHero', () => {
  it('renders the emoji when there is no hero', async () => {
    const target = render(undefined);
    const figure = target.querySelector('figure[data-testid="hero"]');
    expect(figure?.getAttribute('data-hero-type')).toBe('emoji');
    expect(figure?.getAttribute('role')).toBe('presentation');
    expect(figure?.textContent).toContain('🚀');
    await expectNoAxeViolations(target);
  });

  it('renders the emoji for an emoji hero', () => {
    const target = render({ type: 'emoji' });
    expect(target.querySelector('figure')?.textContent).toContain('🚀');
  });

  it('renders an image hero with its light and dark URLs and its alt', async () => {
    const target = render({ type: 'image', image: { url: '/light.png', urlDark: '/dark.png', alt: 'A hero' } });
    const figure = target.querySelector('figure');
    expect(figure?.getAttribute('data-hero-type')).toBe('image');
    expect(figure?.hasAttribute('role')).toBe(false);
    expect(figure?.querySelector('img')?.getAttribute('src')).toBe('/light.png');
    expect(figure?.querySelector('img')?.getAttribute('alt')).toBe('A hero');
    expect(figure?.querySelector('source')?.getAttribute('srcset')).toBe('/dark.png');
    expect(figure?.textContent).not.toContain('🚀');
    await expectNoAxeViolations(target);
  });

  it('renders an image without alt text as decorative', async () => {
    const target = render({ type: 'image', image: { url: '/light.png' } });
    const figure = target.querySelector('figure');
    expect(figure?.getAttribute('role')).toBe('presentation');
    expect(figure?.querySelector('img')?.getAttribute('alt')).toBe('');
    await expectNoAxeViolations(target);
  });
});
