/**
 * `AdminTable.svelte`: a captioned table of typed columns in a labelled, focusable scroll region, with row headers, a sticky column, an optional row selection whose state the caller holds, controlled sorting, pagination and an empty state.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { Snippet } from 'svelte';
import type { AdminColumn, AdminTableSelection, AdminTableSort, PaginationProps } from '.';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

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
    sticky: true,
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
    sort?: AdminTableSort;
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
      sort: options.sort,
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
    expect(headers[0].className).toContain('sticky');
    expect(headers[1].className).not.toContain('sticky');
    expect(target.querySelectorAll('[data-testid="test-row"]')).toHaveLength(3);
  });

  it('renders the row-header column as a row header and the others through their snippets', () => {
    render();
    const row = target.querySelectorAll('[data-testid="test-row"]')[1];
    const header = row.children[0];
    expect(header.tagName).toBe('TH');
    expect(header.getAttribute('scope')).toBe('row');
    expect(header.className).toContain('sticky');
    expect(header.querySelector('a')?.getAttribute('href')).toBe('/r2');
    const note = row.children[1];
    expect(note.tagName).toBe('TD');
    expect(note.getAttribute('data-testid')).toBe('test-note-cell');
    expect(note.className).toBe('whitespace-nowrap');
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

  it('gives selection checkboxes the kit checkbox style', () => {
    render({ selection: true });
    for (const box of target.querySelectorAll('input[type="checkbox"]')) {
      expect(box.classList).toContain('checkbox');
      expect(box.classList).toContain('checkbox-primary');
    }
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

const SORTABLE_COLUMNS: Array<AdminColumn<Row>> = [
  { ...COLUMNS[0], sortable: true },
  {
    id: 'email',
    header: 'Email',
    sortable: true,
    cell: createRawSnippet<[Row]>((row) => ({ render: () => `<span>${row().id}@example.org</span>` }))
  },
  COLUMNS[1]
];

function sortHref(column: string, direction: 'ascending' | 'descending'): string {
  return `/list?sort=${column}&direction=${direction}`;
}

function headerCells(): Array<HTMLTableCellElement> {
  return Array.from(target.querySelectorAll<HTMLTableCellElement>('thead th'));
}

function rowNames(): Array<string> {
  return Array.from(target.querySelectorAll('[data-testid="test-row"] th')).map((th) => th.textContent?.trim() ?? '');
}

describe('AdminTable sorting', () => {
  it('links sortable headers and marks only the active column with aria-sort', async () => {
    render({ columns: SORTABLE_COLUMNS, sort: { column: 'name', direction: 'ascending', href: sortHref } });
    await tick();
    const [name, email, note] = headerCells();
    expect(name.getAttribute('aria-sort')).toBe('ascending');
    expect(email.hasAttribute('aria-sort')).toBe(false);
    expect(note.hasAttribute('aria-sort')).toBe(false);
    expect(name.getAttribute('data-testid')).toBe('test-name-header');

    const nameLink = name.querySelector('a')!;
    expect(nameLink.getAttribute('href')).toBe('/list?sort=name&direction=descending');
    expect(nameLink.textContent?.trim()).toBe('Name');
    for (const cls of ['inline-flex', 'items-center', 'gap-xs', 'font-bold']) expect(nameLink.classList).toContain(cls);
    expect(email.querySelector('a')?.getAttribute('href')).toBe('/list?sort=email&direction=ascending');
    expect(note.querySelector('a, button')).toBeNull();
    expect(note.textContent?.trim()).toBe('Note');

    const activeIcon = nameLink.querySelector('svg')!;
    expect(activeIcon.getAttribute('aria-hidden')).toBe('true');
    expect(activeIcon.classList).toContain('text-primary');
    const inactiveIcon = email.querySelector('svg')!;
    expect(inactiveIcon.getAttribute('aria-hidden')).toBe('true');
    expect(inactiveIcon.classList).toContain('text-secondary');
    expect(note.querySelector('svg')).toBeNull();

    expect(target.querySelector('caption')?.textContent).toBe(
      'The rows adminApp.kit.table.sortedAscending{"column":"Name"}'
    );
    const sentence = target.querySelector('caption .sr-only')!;
    expect(sentence.textContent).toBe('adminApp.kit.table.sortedAscending{"column":"Name"}');
    await expectNoAxeViolations(target);
  });

  it('names a descending sort in the caption and on the active header', async () => {
    render({ columns: SORTABLE_COLUMNS, sort: { column: 'email', direction: 'descending', href: sortHref } });
    await tick();
    const [name, email] = headerCells();
    expect(email.getAttribute('aria-sort')).toBe('descending');
    expect(name.hasAttribute('aria-sort')).toBe(false);
    expect(email.querySelector('a')?.getAttribute('href')).toBe('/list?sort=email&direction=ascending');
    expect(email.querySelector('svg')?.classList).toContain('text-primary');
    expect(target.querySelector('caption .sr-only')?.textContent).toBe(
      'adminApp.kit.table.sortedDescending{"column":"Email"}'
    );
    await expectNoAxeViolations(target);
  });

  it('holds buttons that call onSort without an href, and never reorders the rows', async () => {
    const onSort = vi.fn();
    render({ columns: SORTABLE_COLUMNS, sort: { column: 'name', direction: 'ascending', onSort } });
    await tick();
    const [name, email, note] = headerCells();
    const nameButton = name.querySelector('button')!;
    expect(nameButton.getAttribute('type')).toBe('button');
    expect(note.querySelector('button')).toBeNull();
    nameButton.click();
    email.querySelector('button')!.click();
    flushSync();
    expect(onSort.mock.calls).toEqual([
      ['name', 'descending'],
      ['email', 'ascending']
    ]);
    expect(rowNames()).toEqual(['Alpha', 'Beta', 'Gamma']);
    await expectNoAxeViolations(target);
  });

  it('has no sort controls or caption sentence without a sort', () => {
    render({ columns: SORTABLE_COLUMNS });
    expect(target.querySelector('thead a, thead button')).toBeNull();
    expect(target.querySelector('caption .sr-only')).toBeNull();
    expect(headerCells().some((th) => th.hasAttribute('aria-sort'))).toBe(false);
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

  it('renders the empty snippet in place of the region, and still the pagination', async () => {
    render({ rows: [], empty: EMPTY, pagination: { ...PAGINATION, page: 4, pageCount: 3 } });
    await tick();
    expect(target.querySelector('[role="region"]')).toBeNull();
    expect(target.querySelector('table')).toBeNull();
    const empty = target.querySelector('[data-testid="test-empty"]')!;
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
