/**
 * The list page and the editor page of the sample collection, mounted from its description alone: the table, its sorted headers and links, the toolbar and the outcomes in the address; a control for every field with the stored or the refused values, the errors, the conflict, and the delete; and no axe violation in each state.
 */
import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { press } from '#lib/admin/components/popup/popup.testUtils.ts';
import { ALLIANCES, CANDIDATES } from '#lib/admin/entities/entities.ts';
import { CONSTITUENCIES, ELECTIONS } from '#lib/admin/structure/structure.ts';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands, UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import { collectionListPage } from '../collectionListPage';
import {
  NORTH,
  ROW_1,
  SAMPLE_DELETION,
  SAMPLE_TRANSFER,
  sampleConstituencies,
  sampleRows,
  SAMPLES,
  SOUTH,
  VERSION_2
} from '../fixtures/sampleCollection';
import { withOutcome } from '../withOutcome';
import type { CollectionQuery } from '../collectionDescription';
import type { CollectionEditorProps } from './CollectionEditor.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

installResizeObserver();

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  goto: vi.fn(async (_url: unknown, _options?: unknown) => undefined),
  runCommand: vi.fn(),
  page: { url: new URL('http://localhost/admin/samples'), state: {} }
}));

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: mocks.track }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ commands: fakeAdminCommands(mocks.runCommand), t, locale: 'en', track: mocks.track })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('$app/state', () => ({ page: mocks.page, navigating: { to: null } }));
vi.mock('$app/navigation', () => ({
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
  goto: mocks.goto,
  onNavigate: vi.fn(),
  refreshAll: vi.fn()
}));
vi.mock('#lib/admin/components/page/index.ts', async () => ({
  AdminPage: (await import('../fixtures/PageStub.svelte')).default
}));

const { CollectionEditor, CollectionPage, takeOutcome } = await import('./index');

const names = { constituencies: { [NORTH]: { en: 'North' }, [SOUTH]: { en: 'South' } } };

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
/** The properties of the mounted editor. */
let editorProps = $state<CollectionEditorProps>()!;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.goto.mockClear();
  mocks.track.mockClear();
  mocks.runCommand.mockReset();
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
  editorProps = {
    collection: SAMPLES,
    data: { row: sampleRows()[0], references: names, entity: null },
    listHref: '/admin/samples',
    ...props
  };
  component = mount(CollectionEditor, { target: document.body, props: editorProps });
  flushSync();
  await tick();
}

/** What a save bar says while there is something to save. */
const UNSAVED = 'adminApp.components.formActions.unsaved';

/** Whether the save bar that holds the save button is shown. */
function isBarShown(saveTestId: string): boolean {
  return !byTestId(saveTestId)!.closest('.invisible');
}

describe('CollectionPage', () => {
  it('shows the described columns, links each row to its editor and each header to its sort', async () => {
    renderList({ page: 1, sort: { column: 'name', direction: 'ascending' } });
    const headers = [...document.querySelectorAll('thead th')];
    expect(headers).toHaveLength(SAMPLES.columns.length);
    expect(headers[0].getAttribute('aria-sort')).toBe('ascending');
    const cells = [...document.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(cells[1]).toContain('Birch');
    expect(cells[1]).toContain('South');
    expect(document.querySelector(`a[href="/admin/samples/${ROW_1}"]`)?.textContent).toBe('Birch');
    headers[1].querySelector('button')!.focus();
    await press('Enter');
    const sorts = [...document.querySelectorAll('[role="dialog"] a')].map((link) => link.getAttribute('href'));
    expect(sorts).toContain('/admin/samples?sort=seats');
    await expectNoAxeViolations(document.body);
  });

  it('offers the import and the export of an empty collection, whose file holds others too', async () => {
    renderList({ page: 1 }, []);
    expect(byTestId('admin-samples-import')).not.toBeNull();
    expect(byTestId('admin-samples-export')).not.toBeNull();
    expect(byTestId('admin-samples-empty')).not.toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('counts the rows in the number format of the language', () => {
    const [row] = sampleRows();
    renderList(
      { page: 1 },
      Array.from({ length: 2345 }, (_, index) => ({ ...row, id: String(index) }))
    );
    expect(document.body.textContent).toContain('adminApp.collections.list.total{"count":2345,"total":"2,345"}');
  });

  it('opens the shared dialogs with the generic words', async () => {
    mocks.runCommand.mockResolvedValue(UNANSWERED);
    renderList({ page: 1 });
    byTestId('admin-samples-export')?.click();
    await tick();
    expect(byTestId('admin-samples-export-dialog')?.textContent).toContain('adminApp.collections.transfer.exportScope');
    expect(mocks.runCommand).toHaveBeenCalledWith('exportRows', { transfer: SAMPLE_TRANSFER.fileSlug, options: [] });
    byTestId('admin-samples-import')?.click();
    await tick();
    expect(byTestId('admin-samples-import-dialog')?.textContent).toContain('adminApp.collections.transfer.importIntro');
    await expectNoAxeViolations(document.body);
  });

  it.each([
    ['created', [['adminRow_saved', { collection: SAMPLES.name, action: 'create' }]]],
    ['deleted', []]
  ] as const)('says that a row was %s, cleans the address and sends the event of a create', async (parameter, sent) => {
    mocks.page.url.searchParams.set(parameter, '');
    renderList({ page: 1 });
    expect(byTestId('admin-samples-status')?.textContent).toContain(`adminApp.collections.list.${parameter}`);
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalled());
    expect(String(mocks.goto.mock.calls[0][0])).toBe('http://localhost/admin/samples');
    expect(mocks.track.mock.calls).toEqual(sent);
  });

  it('reads that a page was opened after a save, as its address was written', async () => {
    mocks.page.url = new URL(withOutcome('http://localhost/admin/settings/languages?a=1', 'saved'));
    expect(takeOutcome()).toBe('saved');
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalled());
    expect(String(mocks.goto.mock.calls[0][0])).toBe('http://localhost/admin/settings/languages?a=1');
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
    expect(postedOf('shade.normal')).toEqual(['#112233']);
    expect(postedOf('shade.dark')).toEqual(['#445566']);
    expect(byTestId<HTMLInputElement>('admin-samples-field-external_id')?.readOnly).toBe(true);
    expect(isBarShown('admin-samples-save')).toBe(false);
    await expectNoAxeViolations(document.body);
  });

  it('starts a new row empty, with an external id to give and nothing to delete', async () => {
    await renderEditor({ data: { row: null, references: names, entity: null } });
    expect(postedOf('name.en')).toEqual(['']);
    expect(postedOf('status')).toEqual(['']);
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
    byTestId('admin-error-summary-toggle')!.click();
    flushSync();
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
    expect(byTestId('admin-samples-save')?.textContent).toContain('adminApp.collections.editor.saveAgain');
    mocks.runCommand.mockResolvedValueOnce({
      type: 'success',
      status: 200,
      data: { type: 'saved', version: VERSION_2 }
    });
    byTestId<HTMLFormElement>('admin-samples-form')!.requestSubmit();
    expect(mocks.runCommand).toHaveBeenCalledExactlyOnceWith(
      'saveRow',
      expect.objectContaining({ collection: SAMPLES.name, id: ROW_1, expectedVersion: VERSION_2 })
    );
  });

  it('sends the event of a create when it opens after one', async () => {
    mocks.page.url.searchParams.set('created', '');
    await renderEditor();
    expect(mocks.track.mock.calls).toEqual([['adminRow_saved', { collection: SAMPLES.name, action: 'create' }]]);
  });

  it('announces every save and sends its event, also a second one in a row', async () => {
    vi.useFakeTimers();
    try {
      await renderEditor({ form: { type: 'saved', version: VERSION_2 } });
      const announcer = byTestId('admin-samples-announcer')!;
      for (let save = 1; save <= 2; save++) {
        expect(announcer.textContent?.trim()).toBe('');
        vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
        flushSync();
        expect(announcer.textContent?.trim()).toBe('adminApp.collections.editor.saved');
        expect(mocks.track.mock.calls).toEqual(
          Array.from({ length: save }, () => ['adminRow_saved', { collection: SAMPLES.name, action: 'save' }])
        );
        editorProps.form = { type: 'saved', version: VERSION_2 };
        flushSync();
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the save bar once another row is chosen', async () => {
    await renderEditor();
    expect(isBarShown('admin-samples-save')).toBe(false);
    byTestId('admin-samples-field-home')?.focus();
    await press('ArrowDown');
    await press('ArrowUp');
    await press('Enter');
    expect(postedOf('home')).toEqual([NORTH]);
    await vi.waitFor(() => expect(isBarShown('admin-samples-save')).toBe(true));
  });

  it('says that there is something to save once what the page holds outside the fields changes', async () => {
    const fields = createRawSnippet(() => ({ render: () => '<p>Own fields</p>' }));
    const extra = { fields, edits: undefined as unknown, create: vi.fn() };
    await renderEditor({ data: { row: null, references: names, entity: null }, extra });
    expect(document.body.textContent).toContain('Own fields');
    expect(document.body.textContent).not.toContain(UNSAVED);
    editorProps.extra = { ...extra, edits: { election: 'e1' } };
    flushSync();
    expect(document.body.textContent).toContain(UNSAVED);
  });

  it('keeps the delete dialog open with the reason a row cannot go, and leaves once it is deleted', async () => {
    await renderEditor();
    const deletion = { ...SAMPLE_DELETION, nominations: 0 };
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'deletion', deletion } });
    byTestId('admin-samples-delete')?.click();
    await vi.waitFor(() => expect(byTestId('admin-samples-deletion')).not.toBeNull());
    mocks.runCommand.mockResolvedValueOnce({
      type: 'failure',
      status: 422,
      data: { type: 'deleteRefused', reason: 'inUse' }
    });
    byTestId('admin-samples-delete-confirm')?.click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.collections.editor.inUse'));
    expect(mocks.goto).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'deleted' } });
    byTestId('admin-samples-delete-confirm')?.click();
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalled());
    expect(String(mocks.goto.mock.calls[0][0])).toContain('/admin/samples?deleted');
    expect(mocks.track.mock.calls).toEqual([['adminRow_saved', { collection: SAMPLES.name, action: 'delete' }]]);
  });
});

describe('CollectionEditor of the electoral structure', () => {
  const NOTHING = { ...SAMPLE_DELETION, nominations: 0, links: 0 };

  function answer(type: 'success' | 'failure', data: object): void {
    mocks.runCommand.mockResolvedValueOnce({ type, status: type === 'success' ? 200 : 409, data });
  }

  async function renderConstituency(form?: CollectionEditorProps['form']): Promise<void> {
    await renderEditor({
      collection: CONSTITUENCIES,
      data: { row: sampleConstituencies()[0], references: names, entity: null },
      form
    });
  }

  it('starts a new election with its usual values, and shows a start after the end on the start', async () => {
    const references = { constituency_groups: {} };
    await renderEditor({ collection: ELECTIONS, data: { row: null, references, entity: null } });
    const posted = new FormData(byTestId<HTMLFormElement>('admin-elections-form')!);
    expect(posted.get('nomination_shape')).toBeTruthy();
    expect(posted.get('current_round')).toBe('1');
    await expectNoAxeViolations(document.body);
    unmount(component!);
    await renderEditor({
      collection: ELECTIONS,
      data: { row: null, references, entity: null },
      form: { type: 'invalid', errors: [{ field: 'election_start_date', code: 'misfit' }], values: {} }
    });
    expect(byTestId('admin-elections-errors')?.textContent).toContain('adminApp.structure.fields.startAfterEnd');
  });

  it('does not offer a constituency as its own parent', async () => {
    await renderConstituency();
    byTestId('admin-constituencies-field-parent')?.click();
    await tick();
    const options = [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent?.trim());
    expect(options.join()).toContain('South');
    expect(options.join()).not.toContain('North');
  });

  it('shows what a delete does and asks for the name when nominations go with it', async () => {
    await renderConstituency();
    answer('success', { type: 'deletion', deletion: SAMPLE_DELETION });
    byTestId('admin-constituencies-delete')?.click();
    await vi.waitFor(() => expect(byTestId('admin-constituencies-deletion')).not.toBeNull());
    expect([...byTestId('admin-constituencies-deletion')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'adminApp.structure.deletion.nominations{"count":2}',
      'adminApp.structure.deletion.constituencyLinks{"count":1}'
    ]);
    expect(byTestId('admin-constituencies-delete-confirm')?.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);
  });

  it('shows the delete again when it changed since, and sends back what was shown', async () => {
    await renderConstituency();
    answer('success', { type: 'deletion', deletion: NOTHING });
    byTestId('admin-constituencies-delete')?.click();
    await vi.waitFor(() =>
      expect(byTestId('admin-constituencies-deletion')?.textContent).toContain('editor.deleteAlone')
    );
    answer('failure', { type: 'deleteRefused', reason: 'changed' });
    answer('success', { type: 'deletion', deletion: { ...NOTHING, links: 3 } });
    byTestId('admin-constituencies-delete-confirm')?.click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.collections.editor.deleteChanged'));
    expect(mocks.runCommand).toHaveBeenCalledWith('deleteRow', {
      collection: CONSTITUENCIES.name,
      id: NORTH,
      expected: NOTHING
    });
    expect(byTestId('admin-constituencies-deletion')?.textContent).toContain('constituencyLinks{"count":3}');
  });

  it('says what stands in the way of a delete instead of offering it', async () => {
    await renderConstituency();
    answer('success', { type: 'deletion', deletion: { ...NOTHING, sole_scopes: 1 } });
    byTestId('admin-constituencies-delete')?.click();
    await vi.waitFor(() =>
      expect(byTestId('admin-constituencies-delete-refusal')?.textContent).toContain('deletion.sole{"count":1}')
    );
    expect(document.querySelector('dialog[open]')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('lists the nominations that contradict a save', async () => {
    await renderConstituency({
      type: 'refused',
      reason: 'nominations',
      nominations: { total: 3, items: [{ id: 'n1', name: 'Aino Example', constituency: { en: 'North' } }] }
    });
    const items = [...byTestId('admin-constituencies-nominations')!.querySelectorAll('li')];
    expect(items.map((li) => li.textContent?.trim())).toEqual([
      'adminApp.collections.editor.nominationIn{"nominee":"Aino Example","constituency":"North"}',
      'adminApp.collections.editor.moreNominations{"count":2}'
    ]);
    await expectNoAxeViolations(document.body);
  });
});

describe('CollectionEditor of an entity', () => {
  const ALLIANCE = {
    id: ROW_1,
    external_id: 'a-1',
    updated_at: VERSION_2,
    name: { en: 'Forest' },
    confirmed: false,
    member_ids: [NORTH],
    image: { path: 'a.png' }
  };
  const visibility = { open: true, nomination: 'none' } as const;

  async function renderAlliance(change: Partial<CollectionEditorProps> = {}): Promise<void> {
    await renderEditor({
      collection: ALLIANCES,
      data: {
        row: ALLIANCE,
        references: { organizations: { [NORTH]: { en: 'Birch party' } } },
        entity: { visibility, confirmedUnder: 0, questions: null, imageUrls: { image: '/storage/a.png' } }
      },
      referenceHref: (_collection, id) => `/admin/parties/${id}`,
      ...change
    });
  }

  it('shows the image, the members and why voters do not see it', async () => {
    await renderAlliance();
    expect(document.querySelector('img')?.getAttribute('src')).toBe('/storage/a.png');
    expect(document.querySelector(`a[href="/admin/parties/${NORTH}"]`)?.textContent).toContain('Birch party');
    const note = byTestId('admin-alliances-visibility')!;
    expect(note.textContent).toContain('visibilityNote.doNotSee{"name":"Forest"}');
    expect(note.textContent).toContain('visibilityNote.notConfirmed');
    byTestId('admin-alliances-field-confirmed')?.click();
    flushSync();
    expect(note.textContent).toContain('visibilityNote.willNotSee');
    expect(note.textContent).not.toContain('visibilityNote.notConfirmed');
    expect(note.textContent).toContain('visibilityNote.noNomination');
    await expectNoAxeViolations(document.body);
  });

  it('says how many nominations lose their confirmation when the Confirmed box is cleared', async () => {
    await renderAlliance({
      data: {
        row: { ...ALLIANCE, confirmed: true },
        references: {},
        entity: { visibility, confirmedUnder: 3, questions: null, imageUrls: {} }
      }
    });
    expect(byTestId('admin-alliances-also-unconfirms')).toBeNull();
    byTestId('admin-alliances-field-confirmed')!.click();
    flushSync();
    expect(byTestId('admin-alliances-also-unconfirms')!.textContent).toContain('alsoUnconfirms{"count":3}');
  });

  it('shows the save bar while the Confirmed box differs from what is stored', async () => {
    await renderAlliance();
    const box = byTestId('admin-alliances-field-confirmed')!;
    expect(isBarShown('admin-alliances-save')).toBe(false);
    box.click();
    await vi.waitFor(() => expect(isBarShown('admin-alliances-save')).toBe(true));
    box.click();
    await vi.waitFor(() => expect(isBarShown('admin-alliances-save')).toBe(false));
  });

  it('offers the information questions of the type, and posts only the changed answers', async () => {
    const question = {
      id: 'q1',
      type: 'text',
      name: 'Motto',
      categoryId: 'c1',
      order: 0
    };
    const opinion = { ...question, id: 'q2', categoryId: 'c2', name: 'Taxes' };
    await renderEditor({
      collection: CANDIDATES,
      data: {
        row: {
          id: ROW_1,
          external_id: 'c-1',
          updated_at: VERSION_2,
          first_name: 'Aino',
          last_name: 'Example',
          confirmed: true,
          image: null,
          answers: {}
        },
        references: {},
        entity: {
          visibility: { open: true, nomination: 'shown' },
          confirmedUnder: 0,
          questions: {
            categories: [
              { id: 'c1', type: 'info', name: 'About', order: 0 },
              { id: 'c2', type: 'opinion', name: 'Views', order: 1 }
            ],
            questions: [question, opinion]
          } as never,
          imageUrls: {}
        }
      }
    });
    const answers = byTestId('admin-candidates-answers')!;
    expect(answers.textContent).toContain('Motto');
    expect(answers.textContent).not.toContain('Taxes');
    expect(byTestId('admin-candidates-visibility')?.textContent).toContain('visibilityNote.see{"name":"Aino Example"}');
    const form = byTestId<HTMLFormElement>('admin-candidates-form')!;
    expect(new FormData(form).has('answers')).toBe(false);
    const input = answers.querySelector<HTMLInputElement>('input[type="text"]')!;
    input.value = 'Onwards';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(JSON.stringify(JSON.parse(String(new FormData(form).get('answers'))))).toContain('Onwards');
    await expectNoAxeViolations(document.body);
  });
});
