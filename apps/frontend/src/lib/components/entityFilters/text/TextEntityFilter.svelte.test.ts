/**
 * `TextEntityFilter`: its status is written into the live region once the typing pauses, and never as the field appears.
 */

import { TextPropertyFilter } from '@openvaa/filters';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TYPING_ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));

const { default: TextEntityFilter } = await import('./TextEntityFilter.svelte');

const props = $state<{ status?: string }>({});
let component: ReturnType<typeof mount>;

beforeEach(() => {
  vi.useFakeTimers();
  props.status = undefined;
});

afterEach(async () => {
  await unmount(component);
  vi.useRealTimers();
});

function render() {
  const filter = new TextPropertyFilter<MaybeWrappedEntityVariant>({ property: 'name' }, 'en');
  component = mount(TextEntityFilter, {
    target: document.body,
    props: {
      filter,
      label: 'Search',
      get status() {
        return props.status;
      }
    }
  });
  flushSync();
  const input = document.body.querySelector('input')!;
  return {
    type(text: string): void {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      flushSync();
    },
    wait(ms: number): void {
      vi.advanceTimersByTime(ms);
      flushSync();
    },
    spoken: () => document.body.querySelector('[aria-live]')!.textContent
  };
}

it('announces the status once the typing pauses, although it came with the first key', () => {
  const { type, wait, spoken } = render();
  type('z');
  props.status = 'No matches';
  flushSync();
  wait(TYPING_ANNOUNCEMENT_DELAY_MS - 1);
  type('zz');
  wait(TYPING_ANNOUNCEMENT_DELAY_MS - 1);
  expect(spoken()).toBe('');
  wait(1);
  expect(spoken()).toBe('No matches');
});

it('empties the region when the status goes', () => {
  const { type, wait, spoken } = render();
  type('z');
  props.status = 'No matches';
  flushSync();
  wait(TYPING_ANNOUNCEMENT_DELAY_MS);
  props.status = undefined;
  flushSync();
  wait(TYPING_ANNOUNCEMENT_DELAY_MS);
  expect(spoken()).toBe('');
});

it('announces nothing as the field appears', () => {
  props.status = 'Showing 3 results';
  const { wait, spoken } = render();
  wait(TYPING_ANNOUNCEMENT_DELAY_MS);
  expect(spoken()).toBe('');
});
