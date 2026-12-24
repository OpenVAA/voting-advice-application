/**
 * `Banner`, mounted for real: it renders the actions it is given inside the actions container, and it reads no app context, so the same banner serves every app. It is mounted with no context, so a banner that read one would throw here.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

const Banner = (await import('./Banner.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the banner with the given props and return the actions container. */
function mountBanner(props: Record<string, unknown>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Banner, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  const container = target.querySelector<HTMLElement>('.vaa-basicPage-actions');
  if (!container) throw new Error('the actions container is missing');
  return container;
}

describe('Banner', () => {
  it('renders the actions it is given inside the actions container', () => {
    const actions = createRawSnippet(() => ({ render: () => '<button data-testid="an-action">An action</button>' }));

    const container = mountBanner({ actions });

    expect(container.querySelector('[data-testid="an-action"]')).not.toBeNull();
  });

  it('renders an empty actions container when it is given none', () => {
    const container = mountBanner({});

    expect(container.children).toHaveLength(0);
  });
});
