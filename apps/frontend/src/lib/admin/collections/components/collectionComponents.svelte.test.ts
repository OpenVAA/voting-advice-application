/**
 * The list page and the editor page of the sample collection, mounted from its description alone: the table, its sorted headers and links, the toolbar and the outcomes in the address; a control for every field with the stored or the refused values, the errors, the conflict, and the delete; and no axe violation in each state.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { collectionListPage } from '../collectionPage';
import { NORTH, ROW_1, SAMPLE_TRANSFER, sampleRows, SAMPLES, SOUTH, VERSION_2 } from '../fixtures/sampleCollection';
import type { CollectionQuery } from '../collectionDescription';
import type { CollectionEditorProps } from './CollectionEditor.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  goto: vi.fn(async (_url: unknown, _options?: unknown) => undefined),
  postAction: vi.fn(),
  page: { url: new URL('http://localhost/admin/samples'), state: {} }
}));

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('#lib/admin/utils/postAction.ts', () => ({ postAction: mocks.postAction }));
vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: mocks.goto, refreshAll: vi.fn() }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy: () => undefined }) }));
vi.mock('#lib/admin/components/page/index.ts', async () => ({
  AdminPage: (await import('../fixtures/PageStub.svelte')).default
}));

const { CollectionEditor, CollectionPage } = await import('./index');

const names = { constituencies: { [NORTH]: { en: 'North' }, [SOUTH]: { en: 'South' } } };

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.goto.mockClear();
  mocks.postAction.mockReset();
  mocks.page.url = new URL('http://localhost/admin/samples');
});

function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`);
}

function renderList(query: CollectionQuery, rows = sampleRows()): void {
  const page = collectionListPage(SAMPLES, rows, query, { t, locale: 'en', names });
  component = mount(CollectionPage, {
    target: document.body,
    props: {
      collection: SAMPLES,
      transfer: SAMPLE_TRANSFER,
      data: { query, page, error: false },
      newHref: '/admin/samples/new',
      rowHref: (id: string) => `/admin/samples/${id}`
    }
  });
  flushSync();
}

async function renderEditor(props: Partial<CollectionEditorProps> = {}): Promise<void> {
  component = mount(CollectionEditor, {
    target: document.body,
    props: {
      collection: SAMPLES,
      data: { row: sampleRows()[0], references: names },
      listHref: '/admin/samples',
      ...props
    }
  });
  flushSync();
  await tick();
}

describe('CollectionPage', () => {
  it('shows the described columns, links each row to its editor and each header to its sort', async () => {
    renderList({ page: 1, sort: { column: 'name', direction: 'ascending' } });
    const headers = [...document.querySelectorAll('thead th')];
    expect(headers).toHaveLength(SAMPLES.columns.length);
    expect(headers[0].getAttribute('aria-sort')).toBe('ascending');
    expect(headers[1].querySelector('a')?.getAttribute('href')).toBe('/admin/samples?sort=seats');
    const cells = [...document.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(cells[1]).toContain('Birch');
    expect(cells[1]).toContain('South');
    expect(document.querySelector(`a[href="/admin/samples/${ROW_1}"]`)?.textContent).toBe('Birch');
    await expectNoAxeViolations(document.body);
  });

  it('offers no export of an empty collection', async () => {
    renderList({ page: 1 }, []);
    expect(byTestId('admin-samples-import')).not.toBeNull();
    expect(byTestId('admin-samples-export')).toBeNull();
    expect(byTestId('admin-samples-empty')).not.toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('opens the shared dialogs with the generic words', async () => {
    mocks.postAction.mockResolvedValue(null);
    renderList({ page: 1 });
    byTestId('admin-samples-export')?.click();
    await tick();
    expect(byTestId('admin-samples-export-dialog')?.textContent).toContain('adminApp.collections.transfer.exportScope');
    expect(mocks.postAction).toHaveBeenCalledWith('exportRows', {});
    byTestId('admin-samples-import')?.click();
    await tick();
    expect(byTestId('admin-samples-import-dialog')?.textContent).toContain('adminApp.collections.transfer.importIntro');
    await expectNoAxeViolations(document.body);
  });

  it.each(['created', 'deleted'] as const)('says that a row was %s and cleans the address', async (parameter) => {
    mocks.page.url.searchParams.set(parameter, '');
    renderList({ page: 1 });
    expect(byTestId('admin-samples-status')?.textContent).toContain(`adminApp.collections.list.${parameter}`);
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalled());
    expect(String(mocks.goto.mock.calls[0][0])).toBe('http://localhost/admin/samples');
  });
});

describe('CollectionEditor', () => {
  /** What the form would post, by name. */
  function postedOf(name: string): Array<FormDataEntryValue> {
    return new FormData(byTestId<HTMLFormElement>('admin-samples-form')!).getAll(name);
  }

  it('fills a control for every field with the stored value', async () => {
    await renderEditor();
    expect(postedOf('name.en')).toEqual(['Birch']);
    expect(postedOf('note')).toEqual(['Tall']);
    expect(postedOf('status')).toEqual(['open']);
    expect(postedOf('moods')).toEqual(['open']);
    expect(postedOf('active')).toHaveLength(1);
    expect(postedOf('seats')).toEqual(['12']);
    expect(postedOf('founded')).toEqual(['2020-02-03']);
    expect(postedOf('home')).toEqual([SOUTH]);
    expect(postedOf('regions')).toEqual([NORTH, SOUTH]);
    expect(byTestId<HTMLInputElement>('admin-samples-field-external_id')?.readOnly).toBe(true);
    expect(byTestId('admin-samples-save')?.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);
  });

  it('starts a new row empty, with an external id to give and nothing to delete', async () => {
    await renderEditor({ data: { row: null, references: names } });
    expect(postedOf('name.en')).toEqual(['']);
    expect(postedOf('status')).toEqual(['']);
    expect(postedOf('expectedVersion')).toEqual([]);
    expect(byTestId<HTMLInputElement>('admin-samples-field-external_id')?.readOnly).toBe(false);
    expect(byTestId('admin-samples-delete')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('keeps the posted values of a refused save and lists its errors', async () => {
    await renderEditor({
      form: {
        type: 'invalid',
        errors: [
          { field: 'note', code: 'tooLong' },
          { field: 'home', code: 'unknownReference' }
        ],
        values: { name: { en: 'Changed' }, note: 'far too long a note', status: 'closed', home: NORTH, moods: [] }
      }
    });
    expect(postedOf('name.en')).toEqual(['Changed']);
    expect(postedOf('note')).toEqual(['far too long a note']);
    expect(postedOf('home')).toEqual([NORTH]);
    const links = [...byTestId('admin-samples-errors')!.querySelectorAll('a')];
    expect(links.map((link) => link.textContent)).toEqual([
      expect.stringContaining('adminApp.collections.errors.tooLong{"max":10}'),
      expect.stringContaining('adminApp.collections.errors.unknownReference')
    ]);
    for (const link of links) expect(document.querySelector(link.getAttribute('href')!)).not.toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('saves again over a newer version', async () => {
    await renderEditor({ form: { type: 'changed', current: { ...sampleRows()[0], updated_at: VERSION_2 } } });
    expect(byTestId('admin-samples-conflict')).not.toBeNull();
    expect(postedOf('expectedVersion')).toEqual([VERSION_2]);
    expect(byTestId('admin-samples-save')?.textContent).toContain('adminApp.collections.editor.saveAgain');
  });

  it('keeps the delete dialog open with the reason a row cannot go, and leaves once it is deleted', async () => {
    await renderEditor();
    byTestId('admin-samples-delete')?.click();
    await tick();
    mocks.postAction.mockResolvedValueOnce({
      type: 'failure',
      status: 422,
      data: { type: 'refused', reason: 'inUse' }
    });
    byTestId('admin-samples-delete-confirm')?.click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.collections.editor.inUse'));
    expect(mocks.goto).not.toHaveBeenCalled();
    mocks.postAction.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'deleted' } });
    byTestId('admin-samples-delete-confirm')?.click();
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalled());
    expect(String(mocks.goto.mock.calls[0][0])).toContain('/admin/samples?deleted');
  });
});
