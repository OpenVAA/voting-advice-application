/**
 * `CollectionList.svelte`: which of its parts are shown for a list with rows, an empty one, one that nothing matches, a page past the last and one that could not be read.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { mockLayout } from '../popup/popup.testUtils';
import type { CollectionListProps } from './CollectionList.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), goto: vi.fn(), onNavigate: vi.fn() }));

mockLayout();

const { CollectionList } = await import('./index');

type Row = { id: string };

const cell = createRawSnippet<[Row, string]>((row) => ({ render: () => `<span>${row().id}</span>` }));
const bulk = createRawSnippet(() => ({ render: () => '<p data-testid="the-bulk">Bulk</p>' }));
const emptyAction = createRawSnippet(() => ({ render: () => '<a href="/new" data-testid="the-action">Add</a>' }));

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  sessionStorage.clear();
  document.body.replaceChildren();
});

function filters(q?: string): CollectionListProps<Row>['filters'] {
  return { fields: [{ type: 'search', name: 'q', value: q }], href: (params) => `/list?${params}` };
}

function pagination(page: number): CollectionListProps<Row>['pagination'] {
  return { page, pageCount: 2, href: (next) => `/list?page=${next}` };
}

/** Mount the list and answer the parts it shows, by the end of their test ids. */
function render(props: Partial<CollectionListProps<Row>>): Array<string> {
  component = mount(CollectionList<Row>, {
    target: document.body,
    props: {
      testIdPrefix: 'x',
      filters: filters(),
      rows: [{ id: 'a' }],
      total: 1,
      totalText: 'One row',
      rowId: ({ id }) => id,
      columns: [{ id: 'id', header: 'Id', rowHeader: true, cell }],
      caption: 'Rows',
      regionLabel: 'The rows',
      emptyText: 'None yet',
      noResultsText: 'No match',
      bulk,
      emptyAction,
      ...props
    }
  });
  flushSync();
  const parts = ['search', 'load-failed', 'total', 'table', 'pager', 'empty', 'no-result', 'out-of-range'];
  return parts.filter((part) => document.querySelector(`[data-testid="x-${part}"]`));
}

function shows(testId: string): boolean {
  return !!document.querySelector(`[data-testid="${testId}"]`);
}

describe('CollectionList', () => {
  it('announces the number of selected rows in a region that is there before the first is selected', () => {
    const state = $state({ selected: new Set<string>() });
    render({
      selection: {
        get selected() {
          return state.selected;
        },
        label: ({ id }) => id,
        selectAllLabel: 'All',
        onChange: () => {}
      }
    });
    const region = document.querySelector('[data-testid="x-selected"]')!;
    expect(region.getAttribute('role')).toBe('status');
    expect(region.textContent?.trim()).toBe('');
    state.selected = new Set(['a']);
    flushSync();
    expect(document.querySelector('[data-testid="x-selected"]')).toBe(region);
    expect(region.textContent).toContain('adminApp.components.table.selected{"count":1}');
  });

  it('shows the search, the total, the table and the pages', async () => {
    expect(render({ pagination: pagination(1) })).toEqual(['search', 'total', 'table', 'pager']);
    expect(shows('the-bulk')).toBe(false);
    await expectNoAxeViolations(document.body);
  });

  it('shows the bulk actions in place of the search while rows are selected, and then gives focus to the table', async () => {
    const state = $state({ selected: new Set(['a']) });
    const parts = render({
      selection: {
        get selected() {
          return state.selected;
        },
        label: ({ id }) => id,
        selectAllLabel: 'All',
        onChange: () => {}
      }
    });
    expect(parts).toEqual(['table']);
    expect(shows('the-bulk')).toBe(true);
    await expectNoAxeViolations(document.body);
    state.selected = new Set();
    flushSync();
    await tick();
    expect(shows('x-search')).toBe(true);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('All');
  });

  it('says that the collection is empty, with its action and no bulk actions', async () => {
    expect(render({ rows: [], total: 0 })).toEqual(['search', 'total', 'table', 'empty']);
    expect(shows('the-action')).toBe(true);
    expect(shows('the-bulk')).toBe(false);
    await expectNoAxeViolations(document.body);
  });

  it('says that nothing matches while a filter is in use', () => {
    expect(render({ rows: [], total: 0, filters: filters('a') })).toEqual(['search', 'total', 'table', 'no-result']);
    expect(document.querySelector('[data-testid="x-clear-all"]')?.getAttribute('href')).toBe('/list?');
  });

  it('links a page past the last to the first', () => {
    expect(render({ rows: [], total: 60, pagination: pagination(3) })).toEqual([
      'search',
      'total',
      'table',
      'pager',
      'out-of-range'
    ]);
    expect(document.querySelector('[data-testid="x-first-page"]')?.getAttribute('href')).toBe('/list?page=1');
  });

  it('leaves the Filters button out only while a shown column offers every filter', () => {
    const props: Partial<CollectionListProps<Row>> = {
      filters: {
        fields: [{ type: 'select', name: 'status', label: 'Status', options: [{ value: 'on', label: 'On' }] }],
        href: (params) => `/list?${params}`
      },
      columns: [
        { id: 'id', header: 'Id', rowHeader: true, cell },
        { id: 'status', header: 'Status', cell, filter: 'status' }
      ]
    };
    render(props);
    expect(shows('x-filters-open')).toBe(false);
    unmount(component!);
    sessionStorage.setItem('adminApp-columns-x', '{"status":false}');
    render(props);
    expect(shows('x-filters-open')).toBe(true);
  });

  it('says that the list could not be read, with the search alone', async () => {
    expect(render({ rows: undefined, loadError: 'Failed' })).toEqual(['search', 'load-failed']);
    await expectNoAxeViolations(document.body);
  });
});
