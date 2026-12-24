/**
 * `MultiConstituencySelector` lists a group's constituencies by their `order` first and then by name, mounted against a fake component context whose `t` returns its key.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Constituency, ConstituencyGroup, Election } from '@openvaa/data';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en' })
}));

const { MultiConstituencySelector } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** An election with one group of the given constituencies, as the minimal stand-ins the selector reads. */
function electionOf(constituencies: Array<{ id: string; name: string; order: number }>): Election {
  const group = {
    id: 'group',
    name: 'Group',
    info: '',
    data: { constituencyIds: constituencies.map(({ id }) => id) },
    constituencies: constituencies as Array<Constituency>
  } as unknown as ConstituencyGroup;
  return { id: 'election', name: 'Election', constituencyGroups: [group] } as unknown as Election;
}

/** Mount the selector and return the names of its options in the order shown. */
function optionNames(props: Record<string, unknown>): Array<string> {
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(MultiConstituencySelector as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return [...target.querySelectorAll('[data-testid="multi-constituency-selector-option"]')].map(
    (input) => input.closest('label')?.textContent?.trim() ?? ''
  );
}

const constituencies = [
  { id: 'c-alpha', name: 'Alpha', order: 2 },
  { id: 'c-beta', name: 'Beta', order: 0 },
  { id: 'c-gamma', name: 'Gamma', order: 1 }
];

describe('MultiConstituencySelector', () => {
  it('lists the constituencies by their order before their names', () => {
    expect(optionNames({ elections: [electionOf(constituencies)] })).toEqual(['Beta', 'Gamma', 'Alpha']);
  });

  it('keeps the given order when sorting is disabled', () => {
    expect(optionNames({ elections: [electionOf(constituencies)], disableSorting: true })).toEqual([
      'Alpha',
      'Beta',
      'Gamma'
    ]);
  });
});
