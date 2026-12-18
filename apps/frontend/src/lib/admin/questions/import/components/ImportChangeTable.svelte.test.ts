/**
 * `ImportChangeTable.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the visually hidden caption naming the item, the column headers of an update and of a create, one row header per change worded by `changeLabel`, and each value's rendering — text verbatim and multiline, numbers in the UI locale, booleans and status as words, lists and objects as code, an empty stored value and a cleared one as their markers — with no axe violation in either mode.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type * as AppShared from '@openvaa/app-shared';
import type { FieldChange } from '../fieldChanges';
import type { ImportChangeTableProps } from './ImportChangeTable.type';

/** A language's name in the fake context's UI locale, as `Intl.DisplayNames` gives it. */
function lang(code: string): string {
  return new Intl.DisplayNames(['fi'], { type: 'language' }).of(code) ?? code;
}

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'fi';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return {
    ...original,
    staticSettings: {
      ...original.staticSettings,
      supportedLocales: [
        { code: 'en', name: 'English', isDefault: true },
        { code: 'fi', name: 'Suomi', isDefault: false }
      ]
    }
  };
});

const { default: ImportChangeTable } = await import('./ImportChangeTable.svelte');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: ImportChangeTableProps): HTMLElement {
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(ImportChangeTable, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const C = 'adminApp.import.changes';
const Q = 'adminApp.questions';

const UPDATE: Array<FieldChange> = [
  { ref: { at: 'locale', field: 'name', locale: 'en' }, before: 'Old name', after: 'New name' },
  { ref: { at: 'locale', field: 'info', locale: 'fi' }, before: undefined, after: 'First line\nSecond line' },
  { ref: { at: 'locale', field: 'short_name', locale: 'en' }, before: 'Short', after: undefined, cleared: true },
  { ref: { at: 'field', field: 'required' }, before: false, after: true },
  { ref: { at: 'path', field: 'custom_data', path: ['weight'] }, before: 1, after: 2.5 },
  { ref: { at: 'field', field: 'elections' }, before: ['e1'], after: ['e1', 'e2'] },
  { ref: { at: 'path', field: 'settings', path: ['limits'] }, before: { min: 1 }, after: { min: 2 } }
];

/** The cells of each body row as text. */
function cells(target: HTMLElement): Array<Array<string | undefined>> {
  return [...target.querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim())
  );
}

describe('ImportChangeTable', () => {
  it('lists an update with a caption, three columns and one row header per change', async () => {
    const target = render({ changes: UPDATE, mode: 'update', name: 'Taxes', kind: 'question' });
    const table = target.querySelector('table');
    expect(table?.getAttribute('data-testid')).toBe('admin-import-changes');
    for (const name of ['table', 'table-sm']) expect(table?.classList).toContain(name);
    const caption = table?.querySelector('caption');
    expect(caption?.classList).toContain('sr-only');
    expect(caption?.textContent?.trim()).toBe(`${C}.caption${JSON.stringify({ name: 'Taxes' })}`);
    expect(
      [...target.querySelectorAll('thead th')].map((th) => [th.textContent?.trim(), th.getAttribute('scope')])
    ).toEqual([
      [`${C}.field`, 'col'],
      [`${C}.before`, 'col'],
      [`${C}.after`, 'col']
    ]);
    const rowHeaders = [...target.querySelectorAll('tbody th')];
    expect(rowHeaders).toHaveLength(UPDATE.length);
    for (const th of rowHeaders) expect(th.getAttribute('scope')).toBe('row');
    expect(cells(target)).toEqual([
      [
        `${C}.fieldLocale${JSON.stringify({ field: `${Q}.editor.fields.name`, language: lang('en') })}`,
        'Old name',
        'New name'
      ],
      [
        `${C}.fieldLocale${JSON.stringify({ field: `${Q}.fields.info`, language: lang('fi') })}`,
        `${C}.empty`,
        'First line\nSecond line'
      ],
      [
        `${C}.fieldLocale${JSON.stringify({ field: `${Q}.fields.shortName`, language: lang('en') })}`,
        'Short',
        `${C}.cleared`
      ],
      [`${Q}.editor.fields.required`, `${C}.false`, `${C}.true`],
      [
        `${C}.path${JSON.stringify({ field: `${C}.fields.customData`, path: 'weight' })}`,
        new Intl.NumberFormat('fi').format(1),
        new Intl.NumberFormat('fi').format(2.5)
      ],
      [`${Q}.fields.elections`, JSON.stringify(['e1']), JSON.stringify(['e1', 'e2'])],
      [
        `${C}.path${JSON.stringify({ field: `${C}.fields.settings`, path: 'limits' })}`,
        JSON.stringify({ min: 1 }, null, 2),
        JSON.stringify({ min: 2 }, null, 2)
      ]
    ]);
    await expectNoAxeViolations(target);
  });

  it("gives the column headers the body's text colour, not the table's dimmed header colour", () => {
    const target = render({ changes: UPDATE, mode: 'update', name: 'Taxes', kind: 'question' });
    expect(target.querySelector('thead')?.classList).toContain('text-base-content');
  });

  it('renders the markers secondary, text multiline and lists and objects as code', () => {
    const target = render({ changes: UPDATE, mode: 'update', name: 'Taxes', kind: 'question' });
    const rows = [...target.querySelectorAll('tbody tr')];
    const empty = rows[1].querySelectorAll('td')[0].querySelector('span');
    expect(empty?.classList).toContain('text-secondary');
    const multiline = rows[1].querySelectorAll('td')[1].querySelector('span');
    expect(multiline?.classList).toContain('whitespace-pre-line');
    expect(multiline?.classList).toContain('wrap-anywhere');
    const cleared = rows[2].querySelectorAll('td')[1].querySelector('span');
    expect(cleared?.textContent?.trim()).toBe(`${C}.cleared`);
    expect(cleared?.classList).toContain('text-secondary');
    for (const index of [5, 6]) {
      for (const td of rows[index].querySelectorAll('td')) {
        const code = td.querySelector('code');
        expect(code?.classList).toContain('whitespace-pre-wrap');
        expect(code?.classList).toContain('wrap-anywhere');
      }
    }
  });

  it('lists a create as Field and Value, with the status in words and a category name label', async () => {
    const target = render({
      changes: [
        { ref: { at: 'locale', field: 'name', locale: 'en' }, before: undefined, after: 'Economy' },
        { ref: { at: 'field', field: 'draft' }, before: undefined, after: true },
        { ref: { at: 'field', field: 'sort_order' }, before: undefined, after: 3 }
      ],
      mode: 'create',
      name: 'Economy',
      kind: 'category'
    });
    expect([...target.querySelectorAll('thead th')].map((th) => th.textContent?.trim())).toEqual([
      `${C}.field`,
      `${C}.value`
    ]);
    expect(cells(target)).toEqual([
      [`${C}.fieldLocale${JSON.stringify({ field: `${Q}.fields.name`, language: lang('en') })}`, 'Economy'],
      [`${C}.fields.draft`, `${Q}.status.draft`],
      [`${C}.fields.sortOrder`, '3']
    ]);
    await expectNoAxeViolations(target);
  });

  it('words a published status as visible', () => {
    const target = render({
      changes: [{ ref: { at: 'field', field: 'draft' }, before: undefined, after: false }],
      mode: 'create',
      name: 'Economy',
      kind: 'category'
    });
    expect(cells(target)).toEqual([[`${C}.fields.draft`, `${Q}.status.visible`]]);
  });
});
