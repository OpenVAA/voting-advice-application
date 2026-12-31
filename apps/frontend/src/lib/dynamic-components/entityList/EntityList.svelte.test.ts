/**
 * `EntityList` with a stand-in for `EntityCard`'s contexts: the pages, the card of the open entity, and that the cards move only when their order alone changes.
 */

import { ENTITY_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { EntityListProps } from './EntityList.type';

const base = {
  locale: 'en',
  t: (key: string) => key,
  track: () => undefined,
  appType: { current: 'contestant' },
  appSettings: { results: { cardContents: { candidate: [], organization: [] } } },
  getRoute: { current: ({ id }: { id: string }) => `/results/${id}` }
};
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => base }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => base }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => base }));

stubMatchMedia();
const { default: EntityList } = await import('./EntityList.svelte');

const animate = vi.fn((..._args: Array<unknown>) => ({ cancel: () => undefined, onfinish: null, currentTime: 0 }));

function cardsOf(ids: Array<string>): EntityListProps['cards'] {
  return ids.map((id) => ({
    headerOnly: true,
    entity: { id, type: ENTITY_TYPE.Candidate, name: id, shortName: id, answers: {}, color: null, image: null } as never
  }));
}

const props = $state<{ ids: Array<string>; currentId?: string }>({ ids: [] });
let teardown: (() => void) | undefined;

beforeEach(() => {
  props.ids = ['a', 'b', 'c', 'd', 'e'];
  props.currentId = undefined;
  Element.prototype.animate = animate as never;
  Element.prototype.getAnimations = () => [];
  // Each card stands 100 px below the one before it.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = 100 * [...(this.parentElement?.children ?? [])].indexOf(this);
    return { top, bottom: top + 90, left: 0, right: 90, width: 90, height: 90 } as DOMRect;
  });
});
afterEach(() => {
  teardown?.();
  vi.restoreAllMocks();
  animate.mockClear();
});

function render(rest: Partial<EntityListProps> = {}) {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(EntityList, {
    target,
    props: {
      itemsPerPage: 2,
      itemsTolerance: 0,
      ...rest,
      get cards() {
        return cardsOf(props.ids);
      },
      get currentId() {
        return props.currentId;
      }
    }
  });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  const list = target.querySelector('[data-testid="entity-list"] > div')!;
  return {
    links: () => [...list.children].map((card) => card.querySelector('a')?.getAttribute('href')),
    current: () => list.querySelector('a[aria-current]')?.getAttribute('href'),
    more: () => target.querySelector<HTMLElement>('[data-testid="entity-list-show-more"]')
  };
}

describe('the pages', () => {
  it('are added one by one, stay while the order changes, and start over with other entities', () => {
    const { links, more } = render();
    expect(links()).toHaveLength(2);
    more()!.click();
    flushSync();
    expect(links()).toHaveLength(4);
    props.ids = ['b', 'a', 'c', 'd', 'e'];
    flushSync();
    expect(links()).toHaveLength(4);
    props.ids = ['b', 'a', 'c', 'd'];
    flushSync();
    expect(more()).not.toBeNull();
  });

  it('stay while the entities picked leave the list one by one, when asked to', () => {
    const { links, more } = render({ keepPages: true });
    more()!.click();
    flushSync();
    props.ids = ['b', 'c', 'd', 'e'];
    flushSync();
    expect(links()).toContain('/results/e');
    expect(more()).toBeNull();
  });

  it('take in the few that would be left over', () => {
    const { links, more } = render({ itemsPerPage: 4, itemsTolerance: 0.25 });
    expect(links()).toHaveLength(5);
    expect(more()).toBeNull();
  });
});

describe('the card of the open entity', () => {
  it('is marked and does what the page asks for in place of opening it', () => {
    props.currentId = 'b';
    const { links, current } = render({ currentAction: '/results' });
    expect(links()).toEqual(['/results/a', '/results']);
    expect(current()).toBe('/results');
  });
});

describe('the cards', () => {
  it('move when their order changes', () => {
    render({ itemsPerPage: 5 });
    animate.mockClear();
    props.ids = ['e', 'b', 'c', 'd', 'a'];
    flushSync();
    expect(animate).toHaveBeenCalled();
  });

  it('come and go at once when others are listed', async () => {
    const { links } = render({ itemsPerPage: 5 });
    props.ids = ['a', 'b', 'x'];
    flushSync();
    const durations = animate.mock.calls.map(([, options]) => (options as { duration: number }).duration);
    expect(Math.max(0, ...durations)).toBeLessThanOrEqual(1);
    expect(links()).toContain('/results/x');
  });
});
