/**
 * `AdminTable.svelte`: a captioned table of typed columns in a labelled region, with row headers, sorting and filters from the column headers, a choice of columns, row actions, groups, an optional row selection whose state the caller holds, pagination and an empty state.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { mockLayout, settle } from '../popup/popup.testUtils';
import type { Snippet } from 'svelte';
import type { ListSort } from '#lib/admin/utils/listQuery.ts';
import type { AdminColumn, AdminTableProps, AdminTableSelection, PaginationProps } from '.';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), goto: vi.fn(), onNavigate: vi.fn() }));

mockLayout();

const { AdminTable } = await import('.');

type Row = { id: string; name: string; note: string };

const ROWS: Array<Row> = [
  { id: 'r1', name: 'Alpha', note: 'first' },
  { id: 'r2', name: 'Beta', note: 'second' },
  { id: 'r3', name: 'Gamma', note: 'third' }
];

const COLUMNS: Array<AdminColumn<Row>> = [
  {
    id: 'name',
    header: 'Name',
    rowHeader: true,
    cell: createRawSnippet<[Row]>((row) => ({ render: () => `<a href="/${row().id}">${row().name}</a>` })),
    headerTestId: 'test-name-header'
  },
  {
    id: 'note',
    header: 'Note',
    cell: createRawSnippet<[Row]>((row) => ({ render: () => `<span>${row().note}</span>` })),
    cellTestId: 'test-note-cell',
    cellClass: 'whitespace-nowrap'
  }
];

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

/** Mounts the table with a selection held in state, as a caller would, and returns the state and the changes. */
function render(
  options: {
    selection?: boolean;
    selected?: Array<string>;
    rows?: Array<Row>;
    columns?: Array<AdminColumn<Row>>;
    pagination?: PaginationProps;
    empty?: Snippet;
    isSelectable?: AdminTableSelection<Row>['isSelectable'];
  } = {}
) {
  target = document.body.appendChild(document.createElement('div'));
  const changes: Array<Array<string>> = [];
  const state = $state({ selected: new Set(options.selected ?? []) });
  const selection: AdminTableSelection<Row> | undefined = options.selection
    ? {
        get selected() {
          return state.selected;
        },
        label: (row) => `Select ${row.name}`,
        selectAllLabel: 'Select all on this page',
        onChange: (next) => {
          changes.push([...next].sort());
          state.selected = next;
        },
        isSelectable: options.isSelectable
      }
    : undefined;
  component = mount(AdminTable<Row>, {
    target,
    props: {
      rows: options.rows ?? ROWS,
      rowId: (row: Row) => row.id,
      columns: options.columns ?? COLUMNS,
      caption: 'The rows',
      regionLabel: 'Scroll the rows',
      regionTestId: 'test-region',
      tableTestId: 'test-table',
      rowTestId: 'test-row',
      selection,
      pagination: options.pagination,
      empty: options.empty
    }
  });
  flushSync();
  return { changes, state };
}

function rowCheckboxes(): Array<HTMLInputElement> {
  return Array.from(target.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]'));
}

function selectAll(): HTMLInputElement {
  return target.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;
}

describe('AdminTable', () => {
  it('renders a captioned table with column headers in order and a row per item', () => {
    render();
    const table = target.querySelector('table')!;
    expect(table.getAttribute('data-testid')).toBe('test-table');
    expect(table.querySelector('caption')?.textContent?.trim()).toBe('The rows');
    const headers = Array.from(table.querySelectorAll('thead th'));
    expect(headers.map((h) => h.textContent?.trim())).toEqual(['Name', 'Note']);
    for (const header of headers) expect(header.getAttribute('scope')).toBe('col');
    expect(headers[0].getAttribute('data-testid')).toBe('test-name-header');
    expect(target.querySelectorAll('[data-testid="test-row"]')).toHaveLength(3);
  });

  it('renders the row-header column as a row header and the others through their snippets', () => {
    render();
    const row = target.querySelectorAll('[data-testid="test-row"]')[1];
    const header = row.children[0];
    expect(header.tagName).toBe('TH');
    expect(header.getAttribute('scope')).toBe('row');
    expect(header.querySelector('a')?.getAttribute('href')).toBe('/r2');
    const note = row.children[1];
    expect(note.tagName).toBe('TD');
    expect(note.getAttribute('data-testid')).toBe('test-note-cell');
    expect(note.className).toContain('whitespace-nowrap');
    expect(note.textContent?.trim()).toBe('second');
  });

  it('puts the table in one labelled, focusable region', () => {
    render();
    const regions = target.querySelectorAll('[role="region"]');
    expect(regions).toHaveLength(1);
    expect(regions[0].getAttribute('data-testid')).toBe('test-region');
    expect(regions[0].getAttribute('tabindex')).toBe('0');
    expect(regions[0].getAttribute('aria-label')).toBe('Scroll the rows');
    expect(regions[0].querySelector('table')).not.toBeNull();
  });

  it('has no checkbox without a selection', () => {
    render();
    expect(target.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(target.querySelectorAll('thead th')).toHaveLength(2);
  });

  it('gives each row a labelled checkbox in its first cell, checked for the selected ids', () => {
    render({ selection: true, selected: ['r2'] });
    const boxes = rowCheckboxes();
    expect(boxes).toHaveLength(3);
    expect(boxes.map((box) => box.getAttribute('aria-label'))).toEqual(['Select Alpha', 'Select Beta', 'Select Gamma']);
    expect(boxes.map((box) => box.checked)).toEqual([false, true, false]);
    const firstRow = target.querySelector('[data-testid="test-row"]')!;
    expect(firstRow.children[0].querySelector('input[type="checkbox"]')).toBe(boxes[0]);
    expect(selectAll().getAttribute('aria-label')).toBe('Select all on this page');
  });

  it('calls onChange with the new set when a row is toggled', () => {
    const { changes } = render({ selection: true, selected: ['r2'] });
    rowCheckboxes()[0].click();
    flushSync();
    expect(changes).toEqual([['r1', 'r2']]);
    expect(rowCheckboxes()[0].checked).toBe(true);
    rowCheckboxes()[1].click();
    flushSync();
    expect(changes[1]).toEqual(['r1']);
    expect(rowCheckboxes()[1].checked).toBe(false);
  });

  it('selects every row on the page from the header, keeping ids of other pages', () => {
    const { changes } = render({ selection: true, selected: ['elsewhere'] });
    expect(selectAll().checked).toBe(false);
    selectAll().click();
    flushSync();
    expect(changes).toEqual([['elsewhere', 'r1', 'r2', 'r3']]);
    expect(selectAll().checked).toBe(true);
    expect(rowCheckboxes().every((box) => box.checked)).toBe(true);
  });

  it('clears only the rows on the page from the header when all are selected', () => {
    const { changes } = render({ selection: true, selected: ['elsewhere', 'r1', 'r2', 'r3'] });
    expect(selectAll().checked).toBe(true);
    expect(selectAll().indeterminate).toBe(false);
    selectAll().click();
    flushSync();
    expect(changes).toEqual([['elsewhere']]);
    expect(rowCheckboxes().some((box) => box.checked)).toBe(false);
  });

  it('marks the header checkbox indeterminate while some rows on the page are selected', () => {
    render({ selection: true, selected: ['r1'] });
    expect(selectAll().checked).toBe(false);
    expect(selectAll().indeterminate).toBe(true);
    rowCheckboxes()[1].click();
    rowCheckboxes()[2].click();
    flushSync();
    expect(selectAll().checked).toBe(true);
    expect(selectAll().indeterminate).toBe(false);
    rowCheckboxes()[0].click();
    rowCheckboxes()[1].click();
    rowCheckboxes()[2].click();
    flushSync();
    expect(selectAll().checked).toBe(false);
    expect(selectAll().indeterminate).toBe(false);
  });

  it('selects from the header when the page is partly selected', () => {
    const { changes } = render({ selection: true, selected: ['r3'] });
    selectAll().click();
    flushSync();
    expect(changes).toEqual([['r1', 'r2', 'r3']]);
    expect(selectAll().indeterminate).toBe(false);
  });

  describe('with isSelectable', () => {
    function notBeta(row: Row): boolean {
      return row.id !== 'r2';
    }

    it('gives a row it refuses an empty first cell and no checkbox', () => {
      render({ selection: true, isSelectable: notBeta });
      expect(rowCheckboxes().map((box) => box.getAttribute('aria-label'))).toEqual(['Select Alpha', 'Select Gamma']);
      const beta = target.querySelectorAll('[data-testid="test-row"]')[1];
      expect(beta.children[0].tagName).toBe('TD');
      expect(beta.children[0].children).toHaveLength(0);
      expect(beta.children).toHaveLength(3);
    });

    it('selects and clears only the selectable rows from the header, keeping other ids', () => {
      const { changes } = render({ selection: true, selected: ['elsewhere'], isSelectable: notBeta });
      selectAll().click();
      flushSync();
      expect(changes).toEqual([['elsewhere', 'r1', 'r3']]);
      expect(selectAll().checked).toBe(true);
      expect(selectAll().indeterminate).toBe(false);
      selectAll().click();
      flushSync();
      expect(changes[1]).toEqual(['elsewhere']);
    });

    it('computes checked and indeterminate over the selectable rows only', () => {
      render({ selection: true, selected: ['r1', 'r3'], isSelectable: notBeta });
      expect(selectAll().checked).toBe(true);
      expect(selectAll().indeterminate).toBe(false);
    });

    it('disables the header checkbox when no row on the page is selectable', () => {
      render({ selection: true, isSelectable: () => false });
      expect(rowCheckboxes()).toHaveLength(0);
      expect(selectAll().disabled).toBe(true);
    });
  });
});

const PAGINATION: PaginationProps = {
  page: 2,
  pageCount: 3,
  href: (page) => `/list?page=${page}`,
  navTestId: 'test-pager',
  previousTestId: 'test-previous',
  nextTestId: 'test-next'
};

const EMPTY = createRawSnippet(() => ({ render: () => '<p data-testid="test-empty">Nothing here.</p>' }));

describe('AdminTable pagination and empty state', () => {
  it('renders the pagination below the scroll region', async () => {
    render({ pagination: PAGINATION });
    await tick();
    const region = target.querySelector('[data-testid="test-region"]')!;
    const pager = target.querySelector('[data-testid="test-pager"]')!;
    expect(region.compareDocumentPosition(pager) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(region.contains(pager)).toBe(false);
    expect(target.querySelector('[data-testid="test-previous"]')?.getAttribute('href')).toBe('/list?page=1');
    expect(target.querySelector('[data-testid="test-next"]')?.getAttribute('href')).toBe('/list?page=3');
    await expectNoAxeViolations(target);
  });

  it('keeps the columns and shows the empty snippet in one row, and still the pagination', async () => {
    render({ rows: [], empty: EMPTY, pagination: { ...PAGINATION, page: 4, pageCount: 3 } });
    await tick();
    expect(target.querySelectorAll('thead th').length).toBeGreaterThan(0);
    const body = target.querySelectorAll('tbody tr');
    expect(body).toHaveLength(1);
    const empty = body[0].querySelector('[data-testid="test-empty"]')!;
    const pager = target.querySelector('[data-testid="test-pager"]')!;
    expect(empty.compareDocumentPosition(pager) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(target.querySelector('[data-testid="test-previous"]')?.getAttribute('href')).toBe('/list?page=3');
    expect(target.querySelector('[data-testid="test-next"]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('keeps the table when there are rows, even with an empty snippet', () => {
    render({ empty: EMPTY });
    expect(target.querySelector('[data-testid="test-empty"]')).toBeNull();
    expect(target.querySelectorAll('[data-testid="test-row"]')).toHaveLength(3);
  });
});

/** Mounts the table with the given properties over the rows and columns above. */
function renderWith(props: Partial<AdminTableProps<Row>>): void {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(AdminTable<Row>, {
    target,
    props: {
      rows: ROWS,
      rowId: ({ id }: Row) => id,
      rowName: ({ name }: Row) => name,
      columns: COLUMNS,
      caption: 'Rows',
      regionLabel: 'The rows',
      tableTestId: 'test-table',
      rowTestId: 'test-row',
      ...props
    }
  });
  flushSync();
}

function byTestId(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
}

async function open(id: string): Promise<void> {
  byTestId(id)!.click();
  await settle();
}

function hrefs(root: HTMLElement): Array<string | null> {
  return [...root.querySelectorAll('a')].map((link) => link.getAttribute('href'));
}

function headers(): Array<string | undefined> {
  return [...target.querySelectorAll('thead th')].map((header) => header.textContent?.trim());
}

describe('AdminTable column menus', () => {
  const columns: Array<AdminColumn<Row>> = [{ ...COLUMNS[0], sortable: true, filter: 'state' }, COLUMNS[1]];

  function renderMenus(current?: ListSort, multiple = false, value?: string): void {
    renderWith({
      columns,
      sort: { current, href: (sort) => (sort ? `/list?${sort.column}:${sort.direction}` : '/list') },
      filters: {
        fields: [
          {
            type: 'select',
            name: 'state',
            label: 'State',
            multiple,
            value,
            options: [
              { value: 'a', label: 'A', count: 2 },
              { value: 'b', label: 'B' }
            ]
          }
        ],
        href: (params) => `/list?${params}`
      }
    });
  }

  it('gives a menu to a column that can be sorted or filtered by, and to no other', () => {
    renderMenus();
    expect(target.querySelectorAll('thead th button')).toHaveLength(1);
    expect(target.querySelector('thead th')?.getAttribute('aria-sort')).toBeNull();
  });

  it('links to both directions and to each value', async () => {
    renderMenus();
    await open('test-name-header-open');
    expect(hrefs(byTestId('test-name-header-open-menu')!)).toEqual([
      '/list?name:ascending',
      '/list?name:descending',
      '/list?state=a',
      '/list?state=b'
    ]);
    await expectNoAxeViolations(document.body);
  });

  it('marks the direction and the value in use, whose links lead back', async () => {
    renderMenus({ column: 'name', direction: 'ascending' }, false, 'a');
    expect(target.querySelector('thead th')?.getAttribute('aria-sort')).toBe('ascending');
    await open('test-name-header-open');
    const menu = byTestId('test-name-header-open-menu')!;
    expect(hrefs(menu)).toEqual(['/list', '/list?name:descending', '/list?', '/list?state=b', '/list?']);
    expect(menu.querySelectorAll('[aria-current="true"]')).toHaveLength(2);
  });

  it('adds a value to the others of a field that takes several', async () => {
    renderMenus(undefined, true, 'a');
    await open('test-name-header-open');
    expect(hrefs(byTestId('test-name-header-open-menu')!).slice(2)).toEqual(['/list?', '/list?state=a%2Cb', '/list?']);
  });
});

describe('AdminTable columns', () => {
  const columns: Array<AdminColumn<Row>> = [
    ...COLUMNS,
    { id: 'extra', header: 'Extra', cell: COLUMNS[1].cell, optional: true }
  ];

  beforeEach(() => sessionStorage.clear());

  it('shows an optional column once it is chosen, counts the changes and keeps them for the session', async () => {
    renderWith({ columns, columnsKey: 'x' });
    expect(headers()).toEqual(['Name', 'Note']);
    expect(byTestId('test-table-columns-badge')).toBeNull();
    await open('test-table-columns');
    byTestId('test-table-columns-extra')!.click();
    byTestId('test-table-columns-note')!.click();
    flushSync();
    expect(headers()).toEqual(['Name', 'Extra']);
    expect(byTestId('test-table-columns-badge')?.textContent?.trim()).toBe('2');
    await expectNoAxeViolations(document.body);
    unmount(component!);
    target.remove();
    renderWith({ columns, columnsKey: 'x' });
    expect(headers()).toEqual(['Name', 'Extra']);
  });

  it('goes back to its own columns', async () => {
    sessionStorage.setItem('adminApp-columns-x', '{"extra":true}');
    renderWith({ columns, columnsKey: 'x' });
    await open('test-table-columns');
    byTestId('test-table-columns-reset')!.click();
    flushSync();
    expect(headers()).toEqual(['Name', 'Note']);
  });
});

describe('AdminTable rows', () => {
  it('extends the selection from the last row clicked with Shift', () => {
    const { changes } = render({ selection: true });
    rowCheckboxes()[0].click();
    flushSync();
    rowCheckboxes()[2].dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true }));
    flushSync();
    expect(changes.at(-1)).toEqual(['r1', 'r2', 'r3']);
  });

  it('ends a row that has actions with a menu named after it', () => {
    renderWith({ actions: ({ id }) => (id === 'r2' ? [] : [{ label: 'Open', href: `/${id}` }]) });
    const menus = [...target.querySelectorAll('[data-testid="test-row-actions"]')];
    expect(menus.map((menu) => menu.getAttribute('aria-label'))).toEqual([
      'adminApp.components.table.rowActions{"name":"Alpha"}',
      'adminApp.components.table.rowActions{"name":"Gamma"}'
    ]);
  });

  it('links a group to where it is edited, after its name', () => {
    renderWith({
      groups: {
        items: [
          { id: 'g1', name: 'One' },
          { id: 'g2', name: 'Two' }
        ],
        of: ({ id }) => (id === 'r3' ? 'g2' : 'g1'),
        edit: (id) => (id === 'g1' ? { href: '/groups/g1', label: 'Edit One' } : undefined)
      }
    });
    const links = [...target.querySelectorAll<HTMLElement>('[data-testid="test-row-group-edit"]')];
    expect(links.map((link) => [link.getAttribute('href'), link.getAttribute('aria-label')])).toEqual([
      ['/groups/g1', 'Edit One']
    ]);
  });

  it('lists the rows below the headings of their groups, which fold and are selected together', async () => {
    const onChange = vi.fn();
    renderWith({
      groups: {
        items: [
          { id: 'g1', name: 'One' },
          { id: 'g2', name: 'Two' },
          { id: 'g3', name: 'None' }
        ],
        of: ({ id }) => (id === 'r3' ? 'g2' : 'g1')
      },
      selection: { selected: new Set(['r1']), label: ({ name }) => name, selectAllLabel: 'All', onChange }
    });
    const headings = [...target.querySelectorAll<HTMLElement>('[data-testid="test-row-group"]')];
    expect(headings.map((heading) => heading.textContent?.trim())).toEqual(['One', 'Two']);
    const bodies = [...target.querySelectorAll('tbody')];
    expect(bodies.map((body) => body.querySelectorAll('[data-testid="test-row"]').length)).toEqual([2, 1]);
    expect(headings.map((heading) => heading.parentElement)).toEqual(bodies);
    const box = headings[0].querySelector('input')!;
    expect(box.indeterminate).toBe(true);
    box.click();
    expect([...onChange.mock.calls[0][0]].sort()).toEqual(['r1', 'r2']);
    await expectNoAxeViolations(target);
    const fold = headings[0].querySelector('button')!;
    fold.click();
    flushSync();
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(target.querySelectorAll('[data-testid="test-row"]')).toHaveLength(1);
  });

  it('leaves the rows of a folded group out of the select-all of the header', () => {
    const onChange = vi.fn<(selected: Set<string>) => void>();
    renderWith({
      groups: {
        items: [
          { id: 'g1', name: 'One' },
          { id: 'g2', name: 'Two' }
        ],
        of: ({ id }) => (id === 'r3' ? 'g2' : 'g1')
      },
      selection: { selected: new Set(), label: ({ name }) => name, selectAllLabel: 'All', onChange }
    });
    const [first, second] = target.querySelectorAll<HTMLElement>('[data-testid="test-row-group"]');
    first.querySelector('button')!.click();
    flushSync();
    selectAll().click();
    expect([...onChange.mock.calls[0][0]]).toEqual(['r3']);
    second.querySelector('button')!.click();
    flushSync();
    expect(selectAll().disabled).toBe(true);
  });
});
