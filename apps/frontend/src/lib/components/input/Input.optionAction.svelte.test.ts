/**
 * The `select-multiple` kind takes a caller's control into each selected row, through the `optionAction` snippet, which is given the row's option.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnyChoice } from '@openvaa/data';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const OPTIONS = [
  { id: 'en', label: 'English' },
  { id: 'fi', label: 'Finnish' },
  { id: 'sv', label: 'Swedish' }
];

const optionAction = createRawSnippet<[AnyChoice]>((option) => ({
  render: () => `<span data-testid="the-action">${option().id}</span>`
}));

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

function actions(): Array<string | null> {
  return [...document.querySelectorAll('[data-testid="the-action"]')].map((el) => el.textContent);
}

describe('Input select-multiple with an optionAction', () => {
  it('renders the control in each selected row with that row’s option, before the row’s own buttons', () => {
    component = mount(Input, {
      target: document.body,
      props: {
        type: 'select-multiple',
        label: 'Languages',
        options: OPTIONS,
        value: ['fi', 'en'],
        optionAction
      } as InputProps
    });
    flushSync();
    expect(actions()).toEqual(['en', 'fi']);
    const row = document.querySelector('[data-ranked-item]')!;
    const action = row.querySelector('[data-testid="the-action"]')!;
    const remove = row.querySelector('button')!;
    expect(action.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders none without a selection', () => {
    component = mount(Input, {
      target: document.body,
      props: { type: 'select-multiple', label: 'Languages', options: OPTIONS, value: [], optionAction } as InputProps
    });
    flushSync();
    expect(actions()).toEqual([]);
  });
});
