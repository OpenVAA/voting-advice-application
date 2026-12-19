/**
 * `Banner`, mounted for real: it renders the actions it is given inside the actions container, and it reads no app context, so the same banner serves every app.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  it('imports no app context and does not branch on the app type', () => {
    const source = readFileSync(join(import.meta.dirname, 'Banner.svelte'), 'utf8');

    expect(source).not.toMatch(/getVoterContext|getContestantContext|getAdminContext|getAppContext|appType/);
  });
});
