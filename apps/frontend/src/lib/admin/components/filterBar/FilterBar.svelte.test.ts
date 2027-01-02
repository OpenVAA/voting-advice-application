/**
 * `FilterBar.svelte`: the search, the form of the filters, the options that follow another field, the picker of a long list, the filters in use and their links.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { mockLayout, settle } from '../popup/popup.testUtils';
import type { FilterBarProps, FilterField } from './FilterBar.type';

function t(key: string, params?: Record<string, unknown>): string {
  if (key === 'adminApp.common.filters.value') return `${params?.field} = ${params?.value}`;
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const goto = vi.hoisted(() => vi.fn());
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('$app/navigation', () => ({ goto }));

mockLayout();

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

async function openFilters(): Promise<void> {
  byTestId('x-filters-open')!.click();
  await settle();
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

function type(value: string): void {
  const input = byTestId<HTMLInputElement>('x-search-input')!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

describe('FilterBar', () => {
  it('has the count, the button of the filters and a GET search, with no filter in use', async () => {
    const target = render({ count: 'Ten rows' });
    expect(byTestId('x-total')?.textContent).toBe('Ten rows');
    const form = byTestId<HTMLFormElement>('x-search')!;
    expect(form.method).toBe('get');
    expect(form.getAttribute('role')).toBe('search');
    expect(byTestId('x-filters-clear')).toBeNull();
    expect(byTestId('x-filters-active')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('has no button when the columns offer every choice', () => {
    render({ inColumns: ['status', 'election', 'area'] });
    expect(byTestId('x-filters-open')).toBeNull();
  });

  it('shows a replacement for the count and the search, and still the filters in use', () => {
    render({
      fields: fields({ area: 's' }),
      replacement: createRawSnippet(() => ({ render: () => '<p data-testid="other">Other</p>' }))
    });
    expect(byTestId('other')).not.toBeNull();
    expect(byTestId('x-search')).toBeNull();
    expect(byTestId('x-filters-active')).not.toBeNull();
  });

  it('applies the search once while it is typed, or at once on Enter, with the filters in use', () => {
    vi.useFakeTimers();
    try {
      render({ kept: { tab: 'two' }, fields: fields({ election: 'e2' }) });
      type('a');
      type('ab');
      expect(goto).not.toHaveBeenCalled();
      vi.runAllTimers();
      const options = { reset: false, replaceState: true };
      expect(goto).toHaveBeenCalledExactlyOnceWith('/list?tab=two&q=ab&status=open&election=e2', options);
      type('abc');
      byTestId('x-search')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      expect(goto).toHaveBeenLastCalledWith('/list?tab=two&q=abc&status=open&election=e2', options);
      vi.runAllTimers();
      expect(goto).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps what is typed when an earlier search is answered', () => {
    vi.useFakeTimers();
    try {
      const props = $state<FilterBarProps>({
        testIdPrefix: 'x',
        fields: fields(),
        href: (params) => `/list?${params}`
      });
      component = mount(FilterBar, { target: document.body, props });
      flushSync();
      type('a');
      vi.runAllTimers();
      type('ab');
      props.fields = fields({ q: 'a' });
      flushSync();
      expect(byTestId<HTMLInputElement>('x-search-input')!.value).toBe('ab');
      vi.runAllTimers();
      props.fields = fields();
      flushSync();
      expect(byTestId<HTMLInputElement>('x-search-input')!.value).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers any value first, except in a field with a default', async () => {
    const target = render();
    await openFilters();
    expect(optionsOf('x-filter-election')).toEqual(['', 'e1', 'e2']);
    expect(optionsOf('x-filter-status')).toEqual(['open', 'all']);
    await expectNoAxeViolations(target);
  });

  it('navigates to the address of the form, with the search and what it keeps', async () => {
    render({ kept: { tab: 'two' }, fields: fields({ q: 'a' }) });
    await openFilters();
    choose('x-filter-election', 'e2');
    submit();
    expect(goto).toHaveBeenCalledExactlyOnceWith('/list?tab=two&q=a&status=open&election=e2', { reset: false });
  });

  it("follows another field's choice before it is applied, and drops a value no longer offered", async () => {
    render({ fields: fields({ election: 'e1', area: 'n' }) });
    await openFilters();
    expect(optionsOf('x-filter-area')).toEqual(['', 'n']);
    expect(byTestId<HTMLSelectElement>('x-filter-area')!.value).toBe('n');
    choose('x-filter-election', 'e2');
    expect(optionsOf('x-filter-area')).toEqual(['', 's']);
    expect(byTestId<HTMLSelectElement>('x-filter-area')!.value).toBe('');
  });

  it('lists each filter in use as a link that removes it alone, and clears them all but the search', async () => {
    const target = render({ kept: { tab: 'two' }, fields: fields({ q: 'a', status: 'all', area: 's' }) });
    const links = [...byTestId('x-filters-active')!.querySelectorAll('a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Status = All', 'Area = South']);
    expect(links[1].getAttribute('aria-label')).toBe('adminApp.common.filters.remove{"filter":"Area = South"}');
    expect(links[1].getAttribute('href')).toBe('/list?tab=two&q=a&status=all');
    expect(byTestId('x-filters-clear')?.getAttribute('href')).toBe('/list?tab=two&q=a');
    await expectNoAxeViolations(target);
  });

  it('shows more than 20 options as a picker that posts its value', async () => {
    const options = Array.from({ length: 21 }, (_, i) => ({ value: `v${i}`, label: `Option ${i}` }));
    render({ fields: [{ type: 'select', name: 'big', label: 'Big', value: 'v3', options }] });
    await openFilters();
    const box = byTestId<HTMLInputElement>('x-filter-big')!;
    expect(box.getAttribute('role')).toBe('combobox');
    expect(box.value).toBe('Option 3');
    submit();
    expect(goto.mock.calls[0][0]).toBe('/list?big=v3');
  });

  it('takes several values of a field that allows them', async () => {
    const options = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' }
    ];
    const target = render({
      fields: [{ type: 'select', name: 'many', label: 'Many', value: 'a,b', multiple: true, options }]
    });
    const links = [...byTestId('x-filters-active')!.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/list?many=b', '/list?many=a']);
    await openFilters();
    submit();
    expect(goto.mock.calls[0][0]).toBe('/list?many=a%2Cb');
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
