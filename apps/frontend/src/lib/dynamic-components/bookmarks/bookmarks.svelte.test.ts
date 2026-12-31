/**
 * The bookmark components against a fake voter context: the button's name and state and the ways to take the list along and what is counted of them.
 */

import { OBJECT_TYPE } from '@openvaa/data';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnyNominationVariant } from '@openvaa/data';
import type { Component } from 'svelte';
import type { BookmarkGroup } from '#lib/utils/bookmarks.ts';

const state = $state({ items: [] as Array<string> });
const track = vi.fn();

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => ({
    t: (key: string) => key,
    track,
    bookmarks: {
      get items() {
        return state.items;
      },
      isBookmarked: ({ id }: { id: string }) => state.items.includes(id),
      toggle: ({ id }: { id: string }) =>
        (state.items = state.items.includes(id) ? state.items.filter((i) => i !== id) : [...state.items, id])
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('$app/state', () => ({ page: { url: new URL('https://vaa.example/bookmarks') } }));

const { BookmarkButton, BookmarksExport } = await import('.');

let teardown: Array<() => void> = [];

beforeEach(() => {
  state.items = [];
  track.mockClear();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.unstubAllGlobals();
});

function render<TProps extends Record<string, unknown>, TExports extends Record<string, unknown>>(
  component: Component<TProps, TExports, string>,
  props: TProps
): { target: HTMLElement; instance: TExports } {
  const target = document.body.appendChild(document.createElement('div'));
  const instance = mount(component, { target, props }) as TExports;
  flushSync();
  teardown.push(() => {
    unmount(instance);
    target.remove();
  });
  return { target, instance };
}

function byTestId(target: ParentNode, id: string): HTMLElement | null {
  return target.querySelector<HTMLElement>(`[data-testid="${id}"]`);
}

describe('BookmarkButton', () => {
  it('is a toggle that tells its state', () => {
    const nomination = { id: 'n1', entity: { name: 'Alice' } } as unknown as AnyNominationVariant;
    const button = byTestId(render(BookmarkButton, { nomination }).target, 'entity-bookmark')!;
    expect(button.getAttribute('aria-label') ?? button.textContent).toContain('bookmarks.toggle');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    flushSync();
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('BookmarksExport', () => {
  function groups(num: number): Array<BookmarkGroup> {
    return [
      {
        election: { id: 'e1', name: 'Election', singleConstituency: {} },
        constituency: { id: 'c1', name: 'North' },
        entities: Array.from({ length: num }, (_, i) => ({
          id: `n${i}`,
          objectType: OBJECT_TYPE.CandidateNomination,
          entity: { id: `c${i}`, type: 'candidate', name: `Candidate ${i}` }
        }))
      }
    ] as unknown as Array<BookmarkGroup>;
  }

  function stubNavigator(values: object): void {
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), values));
  }

  it('copies the list, says so and counts it', async () => {
    const writeText = vi.fn(async () => undefined);
    stubNavigator({ clipboard: { writeText } });
    const { target } = render(BookmarksExport, { groups: groups(2) });
    byTestId(target, 'bookmarks-copy')!.click();
    await vi.waitFor(() => expect(track).toHaveBeenCalledWith('bookmarks_export', { method: 'copy', numBookmarks: 2 }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('- Candidate 1'));
    await vi.waitFor(() => expect(target.textContent).toContain('bookmarks.export.copied'));
  });

  it('says so when copying is refused, and counts nothing', async () => {
    stubNavigator({ clipboard: { writeText: async () => Promise.reject(new Error('refused')) } });
    const { target } = render(BookmarksExport, { groups: groups(1) });
    byTestId(target, 'bookmarks-copy')!.click();
    await vi.waitFor(() => expect(target.textContent).toContain('bookmarks.export.copyFailed'));
    expect(track).not.toHaveBeenCalled();
  });

  it('has the same ways to take the list in a menu', async () => {
    const writeText = vi.fn(async () => undefined);
    stubNavigator({ clipboard: { writeText } });
    const { target } = render(BookmarksExport, { groups: groups(2) });
    byTestId(target, 'bookmarks-export-open')!.click();
    await tick();
    const items = [...target.querySelectorAll<HTMLElement>('[role=menuitem]')];
    expect(items.map((item) => item.textContent?.trim())).toEqual(['bookmarks.export.copy', 'bookmarks.export.email']);
    items[0].click();
    await vi.waitFor(() => expect(track).toHaveBeenCalledWith('bookmarks_export', { method: 'copy', numBookmarks: 2 }));
  });

  it('says so when the email does not hold the whole list', () => {
    function says(num: number): boolean {
      const { target } = render(BookmarksExport, { groups: groups(num) });
      expect(byTestId(target, 'bookmarks-email')!.getAttribute('href')).toMatch(/^mailto:\?/);
      return !!target.textContent?.includes('bookmarks.export.truncated');
    }
    expect(says(2)).toBe(false);
    expect(says(300)).toBe(true);
  });
});
