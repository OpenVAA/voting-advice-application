/**
 * The filters of `EntityListControls` and `EntityListWithControls` in the app's drawer: the button that opens them keeps the focus to return to, and their use is reported once however the drawer closes.
 */

import { ENTITY_TYPE } from '@openvaa/data';
import { FilterGroup, TextPropertyFilter } from '@openvaa/filters';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { Component } from 'svelte';

const callbacks = vi.hoisted(() => ({
  before: [] as Array<() => void>,
  after: [] as Array<(navigation: unknown) => void>
}));
vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (callback: () => void) => callbacks.before.push(callback),
  afterNavigate: (callback: (navigation: unknown) => void) => callbacks.after.push(callback)
}));

const track = vi.fn();
const context = {
  locale: 'en',
  t: (key: string) => key,
  track,
  appType: { current: 'contestant' },
  appSettings: { results: { cardContents: { candidate: [], organization: [] } } },
  getRoute: { current: () => '#' }
};
/** The group of the filter context, and its count of changes. */
const active = $state<{ version: number }>({ version: 0 });
let group = $state.raw(newGroup());
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/filter/index.ts', () => ({
  getFilterContext: () => ({
    get version() {
      return active.version;
    },
    get filterGroup() {
      return group;
    }
  })
}));

// Reduced motion: the drawer closes without its animation.
stubMatchMedia('prefers-reduced-motion');
polyfillDialogs();
// Ends at once, so that a card that leaves is gone.
Element.prototype.animate = vi.fn(() => {
  const animation = { cancel: () => undefined, onfinish: null as (() => void) | null, currentTime: 0 };
  setTimeout(() => animation.onfinish?.());
  return animation;
}) as never;
Element.prototype.getAnimations = () => [];
const { default: DrawerHost } = await import('#lib/components/modal/drawerHost/DrawerHost.svelte');
const { default: EntityListControls } = await import('./EntityListControls.svelte');
const { default: EntityListWithControls } = await import('./EntityListWithControls.svelte');

const entities = ['ada', 'bo'].map(
  (name) => ({ id: name, type: ENTITY_TYPE.Candidate, name, shortName: name, answers: {} }) as never
);
const PAGE = { route: { id: '/results' }, params: {} };
const OTHER_PAGE = { route: { id: '/questions' }, params: {} };

function newGroup(): FilterGroup<MaybeWrappedEntityVariant> {
  const filterGroup = new FilterGroup<MaybeWrappedEntityVariant>([
    new TextPropertyFilter<MaybeWrappedEntityVariant>({ property: 'name', name: 'Name' }, 'en')
  ]);
  filterGroup.onChange(() => active.version++);
  return filterGroup;
}

function filterBy(text: string): void {
  (group.filters[0] as TextPropertyFilter<MaybeWrappedEntityVariant>).include = text;
  flushSync();
}

let teardown: Array<() => void> = [];

beforeEach(() => {
  track.mockClear();
  callbacks.before = [];
  callbacks.after = [];
  group = newGroup();
  drawerHost.hasRoom = true;
});
afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  drawerHost.hasRoom = false;
});

function mountInBody(component: Component<never>, props: object = {}): { target: HTMLElement; destroy: () => void } {
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(component, { target, props: props as never });
  flushSync();
  let isMounted = true;
  function destroy(): void {
    if (!isMounted) return;
    isMounted = false;
    void unmount(mounted);
    target.remove();
    flushSync();
  }
  teardown.push(destroy);
  return { target, destroy };
}

function navigate(): void {
  for (const callback of callbacks.before) callback();
  for (const callback of callbacks.after) callback({ from: PAGE, to: OTHER_PAGE });
  flushSync();
}

describe.each([
  ['EntityListControls', EntityListControls, () => ({ filterGroup: group, onUpdate: () => undefined })],
  ['EntityListWithControls', EntityListWithControls, () => ({})]
] as Array<[string, Component<never>, () => object]>)('the filters of %s', (_, component, getProps) => {
  function render() {
    const { target: host } = mountInBody(DrawerHost as Component<never>);
    const { target, destroy } = mountInBody(component, { entities, ...getProps() });
    function button(): HTMLElement {
      return target.querySelector<HTMLElement>('[data-testid="entity-list-filter"]')!;
    }
    button().focus();
    button().click();
    flushSync();
    return {
      button,
      destroy,
      press: (text: string) => {
        const pressed = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;
        pressed.focus();
        pressed.click();
        flushSync();
      }
    };
  }

  it('return the focus to their button after the first filter is applied and after a reset', () => {
    const { button, press } = render();
    const opener = button();
    expect(drawerHost.current).not.toBeNull();
    filterBy('ada');
    expect(opener.textContent).toContain('1');
    press('entityFilters.applyAndClose');
    expect(drawerHost.current).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(track.mock.calls).toEqual([['filters_active', { count: 1 }]]);

    track.mockClear();
    opener.click();
    flushSync();
    press('entityFilters.reset');
    expect(drawerHost.current).toBeNull();
    expect(opener.textContent).not.toContain('1');
    expect(button()).toBe(opener);
    expect(document.activeElement).toBe(opener);
    expect(track.mock.calls).toEqual([['filters_reset']]);
  });

  it('are reported once when a navigation closes their column', () => {
    render();
    filterBy('ada');
    navigate();
    expect(drawerHost.current).toBeNull();
    expect(track.mock.calls).toEqual([['filters_active', { count: 1 }]]);
    navigate();
    expect(track).toHaveBeenCalledOnce();
  });

  it('are reported when the list goes away with them open', () => {
    const { destroy } = render();
    filterBy('ada');
    destroy();
    expect(drawerHost.current).toBeNull();
    expect(track.mock.calls).toEqual([['filters_active', { count: 1 }]]);
  });

  it('are not reported while none is in use', () => {
    render();
    navigate();
    expect(drawerHost.current).toBeNull();
    expect(track).not.toHaveBeenCalled();
  });
});

describe('the filters of a list whose navigation has changed its group', () => {
  it('are those that were open', () => {
    const { target } = mountInBody(EntityListWithControls as Component<never>, { entities });
    mountInBody(DrawerHost as Component<never>);
    target.querySelector<HTMLElement>('[data-testid="entity-list-filter"]')!.click();
    filterBy('ada');
    group = newGroup();
    flushSync();
    navigate();
    expect(track.mock.calls).toEqual([['filters_active', { count: 1 }]]);
  });
});

describe('the search of EntityListWithControls', () => {
  it('narrows the list as the user types', async () => {
    const { target } = mountInBody(EntityListWithControls as Component<never>, { entities });
    const input = target.querySelector('input')!;
    for (const [text, names] of [
      ['ad', ['ada']],
      ['b', ['bo']],
      ['', ['ada', 'bo']]
    ] as const) {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await vi.waitFor(() => {
        expect([...target.querySelectorAll('h3')].map((title) => title.textContent?.trim())).toEqual(names);
      });
    }
  });
});
