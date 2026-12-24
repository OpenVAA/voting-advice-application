/**
 * The Admin App's password-reset page: the home it hands the shared screen names the page's language on a page with no project, the default one included, and is the plain route on a page of a project.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  page: { data: {} as { projectId?: string | null } },
  screenProps: undefined as undefined | { homeHref: string }
}));

vi.mock('$app/state', () => ({ page: fakes.page }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t: (key: string) => key,
    setPassword: vi.fn(),
    getRoute: { current: () => '/admin' },
    locale: 'en'
  })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ pageStyles: { use: () => undefined } })
}));
vi.mock('#lib/dynamic-components/accountScreens/index.ts', () => ({
  PasswordResetScreen: (_anchor: unknown, props: { homeHref: string }) => {
    fakes.screenProps = props;
  }
}));

const Page = (await import('./+page.svelte')).default;

let component: Record<string, unknown> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  fakes.screenProps = undefined;
});

describe('the Admin App password-reset page', () => {
  it.each([
    [null, '/en/admin'],
    ['00000000-0000-0000-0000-000000000001', '/admin']
  ])('on a page whose project is %s, leads to %s', (projectId, expected) => {
    fakes.page.data = { projectId };
    component = mount(Page, {
      target: document.body,
      props: { data: { email: 'admin@example.test' } as never }
    });
    flushSync();
    expect(fakes.screenProps?.homeHref).toBe(expected);
  });
});
