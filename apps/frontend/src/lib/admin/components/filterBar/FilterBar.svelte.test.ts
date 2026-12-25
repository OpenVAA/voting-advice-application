/**
 * `FilterBar.svelte`: the form it posts, the options that follow another field, the picker of a long list, the filters in use and their links.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { FilterBarProps, FilterField } from './FilterBar.type';

function t(key: string, params?: Record<string, unknown>): string {
  if (key === 'adminApp.common.filters.value') return `${params?.field} = ${params?.value}`;
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const goto = vi.hoisted(() => vi.fn());
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('$app/navigation', () => ({ goto }));

const { FilterBar, isNarrowed } = await import('./index');

const AREAS = [
  { value: 'n', label: 'North', election: 'e1' },
  { value: 's', label: 'South', election: 'e2' }
];

function fields(values: Record<string, string> = {}): Array<FilterField> {
  return [
    { type: 'search', name: 'q', value: values.q },
    {
      type: 'select',
      name: 'status',
      label: 'Status',
      value: values.status ?? 'open',
      defaultValue: 'open',
      options: [
        { value: 'open', label: 'Open' },
        { value: 'all', label: 'All' }
      ]
    },
    {
      type: 'select',
      name: 'election',
      label: 'Election',
      value: values.election,
      options: [
        { value: 'e1', label: 'One' },
        { value: 'e2', label: 'Two' }
      ]
    },
    {
      type: 'select',
      name: 'area',
      label: 'Area',
      value: values.area,
      options: ({ election }) => AREAS.filter((area) => !election || area.election === election)
    }
  ];
}

let component: ReturnType<typeof mount> | undefined;

beforeEach(() => goto.mockReset());

afterEach(() => {
  if (component) unmount(component);
  document.body.replaceChildren();
});

function render(props: Partial<FilterBarProps> = {}): HTMLElement {
  component = mount(FilterBar, {
    target: document.body,
    props: { testIdPrefix: 'x', fields: fields(), href: (params) => `/list?${params}`, ...props }
  });
  flushSync();
  return document.body;
}

function byTestId<TElement extends HTMLElement>(id: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${id}"]`);
}

function choose(id: string, value: string): void {
  const select = byTestId<HTMLSelectElement>(id)!;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

function optionsOf(id: string): Array<string> {
  return [...byTestId<HTMLSelectElement>(id)!.options].map(({ value }) => value);
}

function submit(): void {
  byTestId('x-filters')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

describe('FilterBar', () => {
  it('is a labelled GET search form with no filter in use', async () => {
    const target = render();
    const form = byTestId<HTMLFormElement>('x-filters')!;
    expect(form.method).toBe('get');
    expect(form.getAttribute('role')).toBe('search');
    expect(byTestId('x-filters-clear')).toBeNull();
    expect(byTestId('x-filters-active')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('offers any value first, except in a field with a default', () => {
    render();
    expect(optionsOf('x-filter-election')).toEqual(['', 'e1', 'e2']);
    expect(optionsOf('x-filter-status')).toEqual(['open', 'all']);
  });

  it('navigates to the address of the form, with what it keeps', () => {
    render({ kept: { tab: 'two' } });
    byTestId<HTMLInputElement>('x-search-input')!.value = 'a';
    choose('x-filter-election', 'e2');
    submit();
    expect(goto).toHaveBeenCalledExactlyOnceWith('/list?tab=two&q=a&status=open&election=e2&area=', { reset: false });
  });

  it("follows another field's choice before it is applied, and drops a value no longer offered", () => {
    render({ fields: fields({ election: 'e1', area: 'n' }) });
    expect(optionsOf('x-filter-area')).toEqual(['', 'n']);
    expect(byTestId<HTMLSelectElement>('x-filter-area')!.value).toBe('n');
    choose('x-filter-election', 'e2');
    expect(optionsOf('x-filter-area')).toEqual(['', 's']);
    expect(byTestId<HTMLSelectElement>('x-filter-area')!.value).toBe('');
  });

  it('lists each filter in use as a link that removes it alone, and clears them all', async () => {
    const target = render({ kept: { tab: 'two' }, fields: fields({ q: 'a', status: 'all', area: 's' }) });
    const links = [...byTestId('x-filters-active')!.querySelectorAll('a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'adminApp.common.search.label = a',
      'Status = All',
      'Area = South'
    ]);
    expect(links[2].getAttribute('aria-label')).toBe('adminApp.common.filters.remove{"filter":"Area = South"}');
    expect(links[2].getAttribute('href')).toBe('/list?tab=two&q=a&status=all');
    expect(byTestId('x-filters-clear')?.getAttribute('href')).toBe('/list?tab=two');
    await expectNoAxeViolations(target);
  });

  it('shows more than 20 options as a picker that posts its value', async () => {
    const options = Array.from({ length: 21 }, (_, i) => ({ value: `v${i}`, label: `Option ${i}` }));
    const target = render({ fields: [{ type: 'select', name: 'big', label: 'Big', value: 'v3', options }] });
    const box = byTestId<HTMLInputElement>('x-filter-big')!;
    expect(box.getAttribute('role')).toBe('combobox');
    expect(box.value).toBe('Option 3');
    submit();
    expect(goto.mock.calls[0][0]).toBe('/list?big=v3');
    await expectNoAxeViolations(target);
  });
});

describe('isNarrowed', () => {
  it('is false at the defaults and true for any other value', () => {
    expect(isNarrowed(fields())).toBe(false);
    expect(isNarrowed(fields({ status: 'all' }))).toBe(true);
    expect(isNarrowed(fields({ q: 'a' }))).toBe(true);
  });
});
