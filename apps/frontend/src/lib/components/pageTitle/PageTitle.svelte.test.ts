/**
 * `PageTitle.svelte`: the focusable `h1` of a page, with the section's icon before it when one is given.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { PageTitle } from './index';
import type { PageTitleProps } from './PageTitle.type';

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
});

function render(props: PageTitleProps): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(PageTitle, { target, props });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return target.querySelector('h1')!;
}

describe('PageTitle', () => {
  it('is an h1 that can take focus, with the title alone as its text', () => {
    const heading = render({ title: 'Questions' });
    expect(heading.textContent?.trim()).toBe('Questions');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.querySelector('svg')).toBeNull();
  });

  it('draws the icon before the title, hidden from assistive technology', () => {
    const heading = render({ title: 'Saved', icon: 'bookmarks', class: 'my-0' });
    const icon = heading.querySelector('[data-testid="page-title-icon"]')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(heading.firstElementChild).toBe(icon);
    expect(heading.textContent?.trim()).toBe('Saved');
    expect(heading.classList.contains('my-0')).toBe(true);
  });
});
