/**
 * `ImportRow.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the row card's title with its fallbacks and the language it is marked with, the meta line with the kind, external id and table or JSON location and an updated question's category, each error with its warning icon and hidden prefix, each notice with its info icon and hidden prefix, the change table in create or update mode, the answer counts and semantic changes of a row needing confirmation, the compact line of an unchanged row, and no axe violation in any state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUESTION_TRANSFER } from '#lib/admin/questions/import/questionTransfer.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type * as AppShared from '@openvaa/app-shared';
import type { ImportPlanRow } from '../importPlan.type';
import type { ImportRowProps } from './ImportRow.type';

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

const { default: ImportRow } = await import('./ImportRow.svelte');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Renders the row inside a list, as the preview does. */
function render(props: Omit<ImportRowProps, 'description'>): HTMLElement {
  const target = document.createElement('ul');
  document.body.append(target);
  const component = mount(ImportRow, { target, props: { ...props, description: QUESTION_TRANSFER } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const R = 'adminApp.import.row';
const I = 'adminApp.import.issue';

function row(overrides: Partial<ImportPlanRow>): ImportPlanRow {
  return {
    kind: 'question',
    externalId: 'q-taxes',
    source: { row: 2, position: 1, columns: {}, empty: [] },
    outcome: 'unchanged',
    changes: [],
    issues: [],
    notices: [],
    names: { file: { en: 'Taxes', fi: 'Verot' } },
    ...overrides
  };
}

function meta(kind: string, externalId: string, location: string): string {
  return `${R}.meta${JSON.stringify({ kind, externalId, location })}`;
}

const TABLE_LOCATION = `${R}.locationTable${JSON.stringify({ row: 2 })}`;

describe('ImportRow', () => {
  it('renders an error row with its title, meta and errors', async () => {
    const target = render({
      row: row({
        outcome: 'error',
        issues: [
          { code: 'invalid_boolean', path: ['questions', 1, 'required'], row: 2, column: 'required' },
          { code: 'empty_external_id', path: ['questions', 1], row: 2 }
        ]
      })
    });
    const card = target.querySelector('li[data-testid="admin-import-row"]');
    expect(card?.getAttribute('data-external-id')).toBe('q-taxes');
    expect(card?.getAttribute('data-kind')).toBe('question');
    for (const name of ['rounded-box', 'border', 'border-base-300', 'p-md']) expect(card?.classList).toContain(name);
    expect(card?.querySelector('h5')?.textContent?.trim()).toBe('Verot');
    expect(card?.querySelector('p.small-info')?.textContent?.trim()).toBe(
      meta(`${R}.kindQuestion`, 'q-taxes', TABLE_LOCATION)
    );
    const errors = [...target.querySelectorAll('[data-testid="admin-import-error"]')];
    expect(errors).toHaveLength(2);
    expect(errors[0].querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(errors[0].querySelector('svg')?.classList).toContain('text-error');
    expect(errors[0].querySelector('.sr-only')?.textContent?.trim()).toBe(`${I}.errorPrefix`);
    expect(errors[0].textContent?.replace(/\s+/g, ' ').trim()).toBe(
      `${I}.errorPrefix ${I}.atColumn${JSON.stringify({ column: 'required', message: 'adminApp.import.issues.invalid_boolean' })}`
    );
    expect(errors[1].textContent?.replace(/\s+/g, ' ').trim()).toBe(
      `${I}.errorPrefix adminApp.import.issues.empty_external_id`
    );
    expect(target.querySelector('[data-testid="admin-import-changes"]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('titles a row without an external id or a name by its location', async () => {
    const target = render({
      row: row({
        externalId: '',
        names: {},
        outcome: 'error',
        issues: [{ code: 'invalid_value', path: ['questions', 1, 'type'], row: 2, column: 'type' }]
      })
    });
    const card = target.querySelector('li[data-testid="admin-import-row"]');
    expect(card?.querySelector('h5')?.textContent?.trim()).toBe(TABLE_LOCATION);
    expect(card?.querySelector('p.small-info')?.textContent?.trim()).toBe(`${R}.kindQuestion · ${TABLE_LOCATION}`);
    await expectNoAxeViolations(target);
  });

  it('locates a JSON row by its 1-based item and collection', async () => {
    const target = render({
      row: row({ kind: 'category', externalId: 'c-economy', source: { position: 0, columns: {}, empty: [] } })
    });
    expect(target.querySelector('p.small-info')?.textContent?.trim()).toBe(
      meta(
        `${R}.kindCategory`,
        'c-economy',
        `${R}.locationJson${JSON.stringify({ position: 1, collection: `${R}.collectionCategories` })}`
      )
    );
    await expectNoAxeViolations(target);
  });

  it("names a row by the file's name in any locale, then the stored name, then the external id", () => {
    const titles = [
      row({ names: { file: { en: 'Taxes' } } }),
      row({ names: { file: { sv: 'Skatter' }, stored: { en: 'Stored taxes' } } }),
      row({ names: { stored: { en: 'Stored taxes' } } }),
      row({ names: {} })
    ].map((value) => render({ row: value }).querySelector('h5')?.textContent?.trim());
    expect(titles).toEqual(['Taxes', 'Skatter', 'Stored taxes', 'q-taxes']);
  });

  it('marks a name with the language it is in, one the project does not offer included', async () => {
    const swedish = row({ names: { file: { fi: ' ', sv: ' Skatter ' } } });
    for (const compact of [false, true]) {
      const target = render({ row: swedish, compact });
      const heading = target.querySelector('h5');
      expect(heading?.textContent).toBe('Skatter');
      expect(heading?.getAttribute('lang')).toBe('sv');
      await expectNoAxeViolations(target);
    }
  });

  it('marks a name in the UI locale or the default locale with that locale, and a title that is no name with none', () => {
    const langs = [
      row({ names: { file: { en: 'Taxes', fi: 'Verot' } } }),
      row({ names: { file: { en: 'Tax', fi: 'Tax' } } }),
      row({ names: { file: { en: 'Taxes' } } }),
      row({ names: {} }),
      row({ externalId: '', names: {} })
    ].map((value) => render({ row: value }).querySelector('h5')?.getAttribute('lang'));
    expect(langs).toEqual(['fi', 'fi', 'en', null, null]);
  });

  it('renders notices with their info icon and hidden prefix', async () => {
    const target = render({
      row: row({ outcome: 'create', notices: [{ code: 'newDraftDefault', params: {} }] })
    });
    const notice = target.querySelector('[data-testid="admin-import-notice"]');
    expect(notice?.classList).toContain('small-info');
    expect(notice?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(notice?.querySelector('svg')?.classList).toContain('text-secondary');
    expect(notice?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      `${I}.noticePrefix adminApp.import.notices.newDraftDefault`
    );
    await expectNoAxeViolations(target);
  });

  it('adds the category to an updated question and shows its changes now and after', async () => {
    const target = render({
      row: row({
        outcome: 'update',
        reference: 'c-economy',
        changes: [{ ref: { at: 'locale', field: 'name', locale: 'fi' }, before: 'Verot', after: 'Verotus' }]
      }),
      referenceName: 'Talous'
    });
    expect(target.querySelector('p.small-info')?.textContent?.trim()).toBe(
      `${meta(`${R}.kindQuestion`, 'q-taxes', TABLE_LOCATION)} · ${R}.inCategory${JSON.stringify({ category: 'Talous' })}`
    );
    const table = target.querySelector('[data-testid="admin-import-changes"]');
    expect(table?.querySelectorAll('thead th')).toHaveLength(3);
    expect(table?.querySelector('caption')?.textContent?.trim()).toBe(
      `adminApp.import.changes.caption${JSON.stringify({ name: 'Verot' })}`
    );
    await expectNoAxeViolations(target);
  });

  it('shows a created row in create mode', async () => {
    const target = render({
      row: row({
        outcome: 'create',
        changes: [{ ref: { at: 'locale', field: 'name', locale: 'en' }, before: undefined, after: 'Taxes' }]
      })
    });
    expect(target.querySelector('p.small-info')?.textContent?.trim()).toBe(
      meta(`${R}.kindQuestion`, 'q-taxes', TABLE_LOCATION)
    );
    expect(target.querySelectorAll('[data-testid="admin-import-changes"] thead th')).toHaveLength(2);
    await expectNoAxeViolations(target);
  });

  it('names an auto-created category by its kind and external id', async () => {
    const target = render({
      row: row({
        kind: 'autoCategory',
        externalId: 'c-new',
        source: undefined,
        outcome: 'create',
        names: {},
        changes: [{ ref: { at: 'field', field: 'draft' }, before: undefined, after: true }]
      })
    });
    expect(target.querySelector('li')?.getAttribute('data-kind')).toBe('autoCategory');
    expect(target.querySelector('h5')?.textContent?.trim()).toBe('c-new');
    expect(target.querySelector('p.small-info')?.textContent?.trim()).toBe(`${R}.kindAutoCategory · c-new`);
    expect(target.querySelectorAll('[data-testid="admin-import-changes"] thead th')).toHaveLength(2);
    await expectNoAxeViolations(target);
  });

  it('shows the answer counts and the semantic changes of a row needing confirmation, before its changes', async () => {
    const target = render({
      row: row({
        outcome: 'update',
        changes: [{ ref: { at: 'choiceLabel', choiceId: '1', locale: 'en' }, before: 'Yes', after: 'Agree' }],
        confirm: {
          changes: [{ code: 'choiceLabel', position: 1, id: 1, label: { en: 'Agree' } }],
          counts: { candidates: 3, organizations: 1 }
        }
      })
    });
    const card = target.querySelector('li[data-testid="admin-import-row"]');
    const semantic = card?.querySelector('[data-testid="admin-import-semantic"]');
    expect(semantic?.tagName).toBe('UL');
    expect(semantic?.querySelectorAll('li')).toHaveLength(1);
    expect(card?.textContent).toContain(
      `adminApp.questions.editor.confirm.counts${JSON.stringify({ candidates: 3, parties: 1 })}`
    );
    const table = card?.querySelector('[data-testid="admin-import-changes"]');
    expect(table).not.toBeNull();
    expect((semantic as Node).compareDocumentPosition(table as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectNoAxeViolations(target);
  });

  it('counts the answers of a category’s questions together', () => {
    const target = render({
      row: row({
        kind: 'category',
        outcome: 'update',
        confirm: {
          changes: [{ code: 'categoryType', from: 'opinion', to: 'info' }],
          wording: [],
          counts: { candidates: 3, organizations: 1 }
        }
      })
    });
    expect(target.textContent).toContain(
      `adminApp.questions.editor.confirm.categoryCounts${JSON.stringify({ total: 4 })}`
    );
    expect(target.textContent).not.toContain('adminApp.questions.editor.confirm.counts');
  });

  it('says the answers could not be counted when the counts are unknown', async () => {
    const target = render({
      row: row({
        outcome: 'update',
        confirm: { changes: [{ code: 'choiceAdded', count: 1 }], counts: null }
      })
    });
    expect(target.textContent).toContain('adminApp.questions.editor.confirm.countsUnknown');
    await expectNoAxeViolations(target);
  });

  it('renders a compact unchanged row as its title and meta only', async () => {
    const target = render({ row: row({}), compact: true });
    const line = target.querySelector('li[data-testid="admin-import-row"]');
    expect(line?.classList).not.toContain('border');
    expect(line?.querySelector('h5')?.textContent?.trim()).toBe('Verot');
    expect(line?.querySelector('p.small-info')?.textContent?.trim()).toBe(
      meta(`${R}.kindQuestion`, 'q-taxes', TABLE_LOCATION)
    );
    expect(
      line?.querySelector('table, [data-testid="admin-import-error"], [data-testid="admin-import-notice"]')
    ).toBeNull();
    await expectNoAxeViolations(target);
  });
});
