/**
 * The questions list page, mounted for real against fake contexts: the table below the headings of its categories, what a question's, a category's and the page's menus offer and do, the actions on several questions, the moves and their refusals, and the dialogs, each opened state without an axe violation. Dragging needs a layout, and is checked in a browser.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mockLayout, press, settle } from '#lib/admin/components/popup/popup.testUtils.ts';
import {
  checkedReply,
  editedDocument,
  importedReply,
  importFixture,
  jsonFile,
  shortenFirst
} from '#lib/admin/questions/import/fixtures/importFiles.ts';
import { QUESTION_LIST_QUERY } from '#lib/admin/questions/listQuery.ts';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type * as WriteExportFile from '#lib/admin/collections/import/writeExportFile.ts';
import type { QuestionListQuery } from '#lib/admin/questions/listQuery.ts';
import type { AiDraftGroup } from '#lib/server/admin/features/aiDrafts.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const runCommand = vi.fn();

const context = {
  t,
  commands: fakeAdminCommands(runCommand),
  track: vi.fn(),
  getRoute: {
    current: (options: string | { route: string; categoryId?: string; questionId?: string }) =>
      typeof options === 'string'
        ? `/route/${options}`
        : `/route/${options.route}/${options.categoryId ?? options.questionId}`
  },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  goto: vi.fn(async (_url: unknown, _options?: unknown) => undefined),
  url: new URL('http://localhost/admin/questions'),
  refreshAll: vi.fn(async () => undefined),
  downloadBlob: vi.fn()
}));

mockLayout();

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ setRouteTitle: () => undefined })
}));
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: mocks.goto,
  refreshAll: mocks.refreshAll
}));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return mocks.url;
    }
  },
  navigating: { to: null }
}));

vi.mock('#lib/admin/collections/import/writeExportFile.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof WriteExportFile>()),
  downloadBlob: mocks.downloadBlob
}));

const Page = (await import('./+page.svelte')).default;

const VERSION = '2026-12-14T10:00:00.123456+00:00';
const EL_1 = '00000000-0000-4000-8000-0000000000e1';
const EL_2 = '00000000-0000-4000-8000-0000000000e2';
const CO_1 = '00000000-0000-4000-8000-0000000000c1';
const CO_2 = '00000000-0000-4000-8000-0000000000c2';

function names(name: string) {
  return { en: name, fi: name, sv: name };
}

function category(id: string, sortOrder: number, overrides: Partial<AdminQuestionCategoryRow> = {}) {
  return {
    id,
    external_id: `ext-${id}`,
    name: names(`Category ${id}`),
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: sortOrder,
    draft: false,
    updated_at: VERSION,
    category_type: 'opinion',
    ...overrides
  } satisfies AdminQuestionCategoryRow;
}

function question(id: string, categoryId: string, overrides: Partial<AdminQuestionRow> = {}) {
  return {
    id,
    external_id: `ext-${id}`,
    name: names(`Question ${id}`),
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: false,
    updated_at: VERSION,
    category_id: categoryId,
    type: 'boolean',
    choices: null,
    ...overrides
  } satisfies AdminQuestionRow;
}

const CATEGORIES = [category('cb', 2), category('ca', 1, { category_type: 'info' })];
const QUESTIONS = [
  question('q1', 'ca'),
  question('q2', 'cb', { draft: true }),
  question('q3', 'cb', { sort_order: 2 })
];

interface PageInput {
  query?: QuestionListQuery;
  categories?: Array<AdminQuestionCategoryRow>;
  questions?: Array<AdminQuestionRow>;
  counts?: Record<string, { candidates: number; organizations: number }> | null;
  elections?: Array<{ id: string; name: string; constituencyIds: Array<string> }>;
  constituencies?: Array<{ id: string; name: string }>;
  error?: boolean;
  drafts?: Array<AiDraftGroup>;
  /** The category id `?created=` names. */
  created?: string;
}

let teardown: Array<() => void> = [];
let restoreDialogs: () => void;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.goto.mockClear();
  mocks.refreshAll.mockClear();
  mocks.downloadBlob.mockReset();
  runCommand.mockReset();
  context.track.mockClear();
  mocks.url = new URL('http://localhost/admin/questions');
});

/** The page's data for an input: its own load's, and the elections and constituencies as the root layout reads them. */
function dataOf(input: PageInput = {}) {
  const elections = input.elections ?? [{ id: EL_1, name: 'Election one', constituencyIds: [CO_1] }];
  return {
    categories: input.categories ?? CATEGORIES,
    questions: input.questions ?? QUESTIONS,
    counts: input.counts === undefined ? { q1: { candidates: 1, organizations: 2 } } : input.counts,
    error: input.error ?? false,
    drafts: input.drafts ?? [],
    electionData: elections.map(({ id, name }) => ({ id, name, constituencyGroupIds: [`group-${id}`] })),
    constituencyData: {
      groups: elections.map(({ id, constituencyIds }) => ({ id: `group-${id}`, constituencyIds })),
      constituencies: input.constituencies ?? []
    }
  };
}

/** The address the page is opened at: the input's filters and its `?created=`. */
function urlOf(input: PageInput): URL {
  const params = QUESTION_LIST_QUERY.toParams(input.query ?? {});
  if (input.created) params.set('created', input.created);
  const search = params.toString();
  return new URL(`http://localhost/admin/questions${search ? `?${search}` : ''}`);
}

/** The page's props, reactive, so a test can replace the data as a reload would. */
let props: { data: ReturnType<typeof dataOf> } = { data: dataOf() };

function render(input: PageInput = {}): HTMLElement {
  mocks.url = urlOf(input);
  const reactive = $state({ data: dataOf(input) });
  props = reactive;
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

const Q = 'adminApp.questions';

/** The accessible names of a dialog's buttons, in document order: the label of an icon button, else its text. */
function buttonNames(dialog: HTMLElement): Array<string> {
  return [...dialog.querySelectorAll('button')].map(
    (button) => button.getAttribute('aria-label') ?? button.textContent?.trim() ?? ''
  );
}

/** The modal's own close-dialog icon button, which every kit dialog carries beside its action row. */
const CLOSE_DIALOG = 'common.closeDialog';

function openDialog(): HTMLDialogElement | undefined {
  return [...document.querySelectorAll('dialog')].find((element) => element.open);
}

/** Type into the open dialog's type-to-confirm field. */
function typePhrase(dialog: HTMLDialogElement, phrase: string): void {
  const field = dialog.querySelector<HTMLInputElement>('input[type="text"]');
  if (!field) throw new Error('no type-to-confirm field');
  field.value = phrase;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

/** Replace the page's data on the next reload, as `refreshAll` would. */
function reloadWith(next: PageInput): void {
  mocks.refreshAll.mockImplementationOnce(async () => {
    props.data = dataOf(next);
  });
}

/** Answer each Command with its reply, by its name. */
function stubCommands(replies: Record<string, unknown>): void {
  runCommand.mockImplementation(async (name: string) => replies[name]);
}

/** The project's export as `exportRows` answers it. */
function exportedReply(imageCount: number) {
  return {
    type: 'success',
    status: 200,
    data: {
      type: 'exported',
      document: importFixture().exported,
      imageCount,
      projectName: 'Project'
    }
  };
}

const SUCCESS = { type: 'success', status: 200 };

/** The body's rows as text: a heading as its category's id, a question as its own. */
function listed(root: ParentNode): Array<string | undefined> {
  return [...root.querySelectorAll<HTMLElement>('tbody tr')].map((row) => row.dataset.entry?.replace('group:', ''));
}

/** The button of the menu of a question or a category. */
function menuOf(id: string): HTMLElement {
  const row = [...document.querySelectorAll<HTMLElement>('tbody tr')].find(
    ({ dataset }) => dataset.entry === id || dataset.entry === `group:${id}`
  );
  return row!.querySelector<HTMLElement>('[aria-haspopup="menu"]')!;
}

/** Open the menu of a question or a category, and answer its items by the end of their test ids. */
async function openMenu(id: string): Promise<Record<string, HTMLElement>> {
  menuOf(id).focus();
  await press('Enter');
  return Object.fromEntries(
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => [
      item.dataset.testid!.replace(/^admin-questions-(row-menu|row|category)-/, ''),
      item
    ])
  );
}

/** Choose an item of the menu of a question or a category. */
async function choose(id: string, item: string): Promise<void> {
  (await openMenu(id))[item].focus();
  await press('Enter');
  await settle();
}

function click(testId: string): Promise<void> {
  byTestId(document, testId)!.click();
  return settle();
}

function statusText(): string | undefined {
  return byTestId(document, 'admin-questions-status')?.textContent?.trim();
}

function refusal(): string | undefined {
  return byTestId(document, 'admin-questions-refused')?.textContent?.trim();
}

async function tickRows(...ids: Array<string>): Promise<void> {
  for (const id of ids) document.querySelector<HTMLInputElement>(`tr[data-entry="${id}"] input`)!.click();
  await settle();
}

const UNREADY = question('q4', 'cb', { draft: true, sort_order: 3, name: { en: 'Unready' } });
const SCOPES = {
  elections: [
    { id: EL_1, name: 'Election one', constituencyIds: [CO_1] },
    { id: EL_2, name: 'Election two', constituencyIds: [CO_2] }
  ],
  constituencies: [
    { id: CO_1, name: 'North' },
    { id: CO_2, name: 'South' }
  ]
};

describe('the questions list page', () => {
  it('lists the questions below the headings of their categories, an empty one included', async () => {
    const target = render({ categories: [...CATEGORIES, category('cc', 3)] });
    expect(listed(target)).toEqual(['ca', 'q1', 'cb', 'q2', 'q3', 'cc']);
    expect(byTestId(target, 'admin-questions-total')?.textContent?.trim()).toBe(
      `${Q}.list.total{"count":3,"categories":3}`
    );
    expect(target.querySelector('tbody th[scope="row"] a')?.getAttribute('href')).toBe('/route/AdminAppQuestion/q1');
    expect(byTestId(target, 'admin-questions-add-question')?.getAttribute('href')).toBe('/route/AdminAppQuestionNew');
    expect(byTestId(target, 'admin-questions-add-category')?.getAttribute('href')).toBe(
      '/route/AdminAppQuestionCategoryNew'
    );
    await expectNoAxeViolations(target);
  });

  it('has the election and constituency columns only where there are several', () => {
    function headers(root: ParentNode): Array<string | undefined> {
      return [...root.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    }
    expect(headers(render())).not.toContain('adminApp.common.filters.election');
    const target = render({
      ...SCOPES,
      questions: [question('q1', 'ca', { election_ids: [EL_2] }), question('q2', 'cb', { entity_type: ['candidate'] })]
    });
    expect(headers(target)).toEqual(
      expect.arrayContaining(['adminApp.common.filters.election', 'adminApp.common.filters.constituency'])
    );
    const rows = [...target.querySelectorAll('[data-testid="admin-questions-row"]')].map((row) => row.textContent);
    expect(rows[0]).toContain('Election two');
    expect(rows[1]).toContain(`${Q}.scope.all`);
    expect(rows[1]).toContain(`${Q}.entityTypes.candidate`);
  });

  it('narrows and sorts by the address, and leaves out the categories without a match', () => {
    const target = render({ query: { status: ['visible'], sort: { column: 'name', direction: 'descending' } } });
    expect(listed(target)).toEqual(['ca', 'q1', 'cb', 'q3']);
    expect(byTestId(target, 'admin-questions-total')?.textContent?.trim()).toBe(`${Q}.list.shown{"shown":2,"total":3}`);
    const none = render({ query: { q: 'nothing' } });
    expect(byTestId(none, 'admin-questions-no-result')).not.toBeNull();
  });

  it('says that there are no categories, with Add category as the main action and Export disabled', async () => {
    const target = render({ categories: [], questions: [] });
    expect(byTestId(target, 'admin-questions-empty')?.textContent).toContain(`${Q}.list.empty`);
    expect(target.querySelectorAll('[data-testid="admin-questions-add-category"]')).toHaveLength(1);
    expect(byTestId(target, 'admin-questions-add-question')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('says that the questions, or only the answer counts, could not be read', async () => {
    const failed = render({ error: true });
    expect(byTestId(failed, 'admin-questions-load-failed')).not.toBeNull();
    expect(byTestId(failed, 'admin-questions-table')).toBeNull();
    expect(byTestId(failed, 'admin-questions-page-actions')).toBeNull();
    const uncounted = render({ counts: null });
    expect(byTestId(uncounted, 'admin-questions-counts-failed')?.getAttribute('role')).toBe('alert');
    expect(uncounted.querySelector('[data-testid="admin-questions-row"]')?.textContent).toContain(
      `${Q}.answers.unavailable`
    );
  });

  it('announces a category that was just created, then takes the parameter out of the address', async () => {
    vi.useFakeTimers();
    render({ created: 'ca', query: { status: ['draft'] } });
    await tick();
    flushSync();
    expect(statusText()).toBe(`${Q}.category.created{"category":"Category ca"}`);
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'category', action: 'create', count: 1 }]
    ]);
    vi.runAllTimers();
    vi.useRealTimers();
    const [url, options] = mocks.goto.mock.calls[0];
    expect(String(url)).toBe('http://localhost/admin/questions?status=draft');
    expect(options).toMatchObject({ replace: true, shallow: true });
  });

  it('shows the drafts waiting for review only when there are some, and keeps the section after the last one', () => {
    expect(byTestId(render(), 'admin-questions-drafts')).toBeNull();
    const target = render({
      drafts: [
        { questionId: 'q1', version: 'v', name: { en: 'Q' }, locale: 'en', kind: 'terms', items: [{ lines: ['Text'] }] }
      ]
    });
    expect(byTestId(target, 'admin-questions-drafts')?.textContent).toContain('Text');
    props.data = dataOf();
    flushSync();
    expect(byTestId(target, 'admin-ai-drafts-none')).not.toBeNull();
  });
});

describe('the menu of a question', () => {
  it('offers its actions, with the reason why one cannot be done', async () => {
    render({ questions: [...QUESTIONS, UNREADY] });
    const items = await openMenu('q4');
    expect(Object.keys(items)).toEqual(['edit', 'visibility', 'duplicate', 'up', 'down', 'move', 'delete']);
    expect(items.edit.getAttribute('href')).toBe('/route/AdminAppQuestion/q4');
    expect(items.visibility.getAttribute('aria-disabled')).toBe('true');
    expect(items.visibility.textContent).toContain(`${Q}.readiness.notReady`);
    expect(items.up.getAttribute('aria-disabled')).not.toBe('true');
    expect(items.down.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);
  });

  it('publishes a draft, reads the list again and says so', async () => {
    render();
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'done', notice: 'published', id: 'q2' } });
    reloadWith({ questions: QUESTIONS.map((row) => ({ ...row, draft: false })) });
    await choose('q2', 'visibility');
    expect(runCommand.mock.calls).toEqual([['setQuestionDraft', { id: 'q2', draft: false }]]);
    expect(statusText()).toBe(`${Q}.publish.questionDone{"question":"Question q2"}`);
    expect(document.activeElement).toBe(menuOf('q2'));
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'publish', count: 1 }]
    ]);
  });

  it('says that a question left the filtered list, and gives focus to its category or the title', async () => {
    render({ query: { status: ['visible'] } });
    runCommand.mockResolvedValue({ ...SUCCESS, data: { type: 'done', notice: 'unpublished', id: 'q1' } });
    reloadWith({ questions: QUESTIONS.map((row) => ({ ...row, draft: row.id === 'q3' ? false : true })) });
    await choose('q1', 'visibility');
    expect(statusText()).toBe(`${Q}.unpublish.questionDone{"question":"Question q1"} ${Q}.list.leftFilter`);
    expect(document.activeElement?.tagName).toBe('H1');
  });

  it('says why a publish was refused', async () => {
    render();
    runCommand.mockResolvedValueOnce({
      type: 'failure',
      status: 422,
      data: { type: 'notReady', reasons: [{ code: 'choicesTooFew' }] }
    });
    await choose('q2', 'visibility');
    expect(refusal()).toContain(`${Q}.publish.refused`);
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    expect(context.track).not.toHaveBeenCalled();
  });

  it('duplicates it, and says when its media was left out', async () => {
    render();
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'created', id: 'q9', isMediaLeftOut: true } });
    await choose('q1', 'duplicate');
    expect(runCommand.mock.calls).toEqual([['duplicateQuestion', { id: 'q1' }]]);
    expect(statusText()).toBe(`${Q}.duplicate.done{"question":"Question q1"} ${Q}.duplicate.media`);
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'duplicate', count: 1 }]
    ]);
  });

  it('deletes it once its external id is typed, after naming its answers', async () => {
    render();
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'done', notice: 'questionsDeleted' } });
    await choose('q1', 'delete');
    const dialog = openDialog()!;
    expect(dialog.textContent).toContain(`${Q}.delete.questionAnswers{"total":3,"candidates":1,"parties":2}`);
    await expectNoAxeViolations(document.body);
    typePhrase(dialog, 'ext-q1');
    reloadWith({ questions: QUESTIONS.slice(1) });
    await click('admin-questions-delete-confirm');
    expect(runCommand.mock.calls).toEqual([['deleteQuestions', { ids: ['q1'] }]]);
    expect(openDialog()).toBeUndefined();
    expect(statusText()).toBe(`${Q}.delete.questionDone{"question":"Question q1"}`);
    expect(document.activeElement).toBe(menuOf('ca'));
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'delete', count: 1 }]
    ]);
  });

  it('keeps a refused delete inside the dialog, and can unpublish instead', async () => {
    render();
    await choose('q1', 'delete');
    typePhrase(openDialog()!, 'ext-q1');
    await click('admin-questions-delete-confirm');
    expect(openDialog()?.textContent).toContain(`${Q}.errors.writeFailed`);
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'done', notice: 'unpublished', id: 'q1' } });
    await click('admin-questions-delete-unpublish-instead');
    expect(runCommand).toHaveBeenLastCalledWith('setQuestionDraft', { id: 'q1', draft: true });
    expect(openDialog()).toBeUndefined();
    expect(statusText()).toBe(`${Q}.unpublish.questionDone{"question":"Question q1"}`);
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'unpublish', count: 1 }]
    ]);
  });

  it('cannot delete it while the answer counts are unknown', async () => {
    render({ counts: null });
    await choose('q1', 'delete');
    const dialog = openDialog()!;
    expect(dialog.dataset.testid).toBe('admin-questions-delete-counts-unknown');
    expect(buttonNames(dialog)).toEqual([`${Q}.delete.unpublishInstead`, 'common.close', CLOSE_DIALOG]);
  });
});

describe('the order of the questions', () => {
  const ORDER = [
    { category_id: 'ca', question_ids: ['q1'] },
    { category_id: 'cb', question_ids: ['q3', 'q2'] }
  ];
  const REORDERED = { questions: [QUESTIONS[0], { ...QUESTIONS[1], sort_order: 3 }, QUESTIONS[2]] };

  it('shows a move at once, saves it, announces it and keeps focus on what moved', async () => {
    const target = render();
    const { promise, resolve } = Promise.withResolvers<unknown>();
    runCommand.mockReturnValueOnce(promise);
    await choose('q2', 'down');
    expect(listed(target)).toEqual(['ca', 'q1', 'cb', 'q3', 'q2']);
    expect(runCommand.mock.calls).toEqual([['reorderQuestions', { order: ORDER, moved: [], confirmed: false }]]);
    reloadWith(REORDERED);
    resolve({ ...SUCCESS, data: { type: 'reordered' } });
    await settle();
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'reorder', count: 1 }]
    ]);
    expect(listed(target)).toEqual(['ca', 'q1', 'cb', 'q3', 'q2']);
    expect(document.activeElement).toBe(menuOf('q2'));
    await vi.waitFor(
      () =>
        expect(byTestId(target, 'admin-questions-reorder-announcer')?.textContent).toContain(
          `${Q}.reorder.movedQuestion{"question":"Question q2","position":2,"count":2,"category":"Category cb"}`
        ),
      { timeout: 3 * ANNOUNCEMENT_DELAY_MS }
    );
  });

  it('moves a category', async () => {
    render();
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'reordered' } });
    await choose('cb', 'up');
    expect(runCommand.mock.calls[0][1]).toMatchObject({ order: [{ category_id: 'cb' }, { category_id: 'ca' }] });
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'category', action: 'reorder', count: 1 }]
    ]);
  });

  it('puts the stored order back when it could not be saved', async () => {
    const target = render();
    await choose('q2', 'down');
    expect(listed(target)).toEqual(['ca', 'q1', 'cb', 'q2', 'q3']);
    expect(refusal()).toBe(`${Q}.reorder.failed`);
    expect(byTestId(target, 'admin-questions-reorder-reload')).toBeNull();
  });

  it('offers to reload when the questions have changed', async () => {
    render();
    runCommand.mockResolvedValueOnce({ type: 'failure', status: 409, data: { type: 'stale' } });
    await choose('q2', 'down');
    expect(refusal()).toContain(`${Q}.reorder.stale`);
    await click('admin-questions-reorder-reload');
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(refusal()).toBeUndefined();
  });

  it('cannot be changed while the list is filtered or sorted, which the menu explains', async () => {
    const target = render({ query: { sort: { column: 'name', direction: 'ascending' } } });
    expect(byTestId(target, 'drag-handle')?.className).toContain('cursor-not-allowed');
    const { down } = await openMenu('q2');
    expect(down.getAttribute('aria-disabled')).toBe('true');
    expect(down.textContent).toContain(`${Q}.reorder.off`);
  });
});

describe('moving questions to a category', () => {
  const MOVED = { questions: [QUESTIONS[0], ...QUESTIONS.slice(1).map((row) => ({ ...row, category_id: 'ca' }))] };

  it('asks for the category, and says where they were moved', async () => {
    render();
    await tickRows('q2', 'q3');
    await click('admin-questions-bulk-move');
    expect(openDialog()?.textContent).toContain(`${Q}.move.title{"count":2}`);
    await expectNoAxeViolations(document.body);
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'reordered' } });
    reloadWith(MOVED);
    await click('admin-questions-move-category');
    expect(runCommand.mock.calls).toEqual([
      [
        'reorderQuestions',
        {
          order: [
            { category_id: 'ca', question_ids: ['q1', 'q2', 'q3'] },
            { category_id: 'cb', question_ids: [] }
          ],
          moved: [
            { id: 'q2', from: 'cb' },
            { id: 'q3', from: 'cb' }
          ],
          confirmed: false
        }
      ]
    ]);
    expect(statusText()).toBe(`${Q}.move.done{"count":2,"category":"Category ca"}`);
    expect(byTestId(document, 'admin-questions-bulk')).toBeNull();
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'move', count: 2 }]
    ]);
  });

  it('says how many of them apply to no one in the new category', async () => {
    const categories = [CATEGORIES[0], { ...CATEGORIES[1], election_ids: [EL_2] }];
    const questions = QUESTIONS.map((row) => (row.id === 'q3' ? { ...row, election_ids: [EL_1] } : row));
    render({ categories, questions });
    await tickRows('q2', 'q3');
    await click('admin-questions-bulk-move');
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'reordered' } });
    reloadWith({ categories, questions: questions.map((row) => ({ ...row, category_id: 'ca' })) });
    await click('admin-questions-move-category');
    expect(statusText()).toBe(`${Q}.move.done{"count":2,"category":"Category ca"} ${Q}.move.noScope{"count":1}`);
  });

  it('leaves out the category the questions are all in', async () => {
    const target = render();
    function offered(): Array<string> {
      return [...openDialog()!.querySelectorAll('[data-testid="admin-questions-move-category"]')].map(
        (option) => option.textContent ?? ''
      );
    }
    await choose('q1', 'move');
    expect(offered()).toEqual([expect.stringContaining('Category cb')]);
    teardown.pop()?.();
    expect(target.isConnected).toBe(false);

    render();
    await tickRows('q1', 'q2');
    await click('admin-questions-bulk-move');
    expect(offered()).toHaveLength(2);
  });

  it('adds a category of the same type on the way', async () => {
    render();
    await choose('q1', 'move');
    await click('admin-questions-move-new');
    const name = byTestId(document, 'admin-questions-move-new-name') as HTMLInputElement;
    expect(document.activeElement).toBe(name);
    name.value = 'Fresh';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    await expectNoAxeViolations(document.body);
    stubCommands({
      createQuestionCategory: { ...SUCCESS, data: { type: 'created', id: 'cn' } },
      reorderQuestions: { ...SUCCESS, data: { type: 'reordered' } }
    });
    reloadWith({ categories: [...CATEGORIES, category('cn', 3, { draft: true, category_type: 'info' })] });
    await click('admin-questions-move-create');
    expect(runCommand.mock.calls[0]).toMatchObject([
      'createQuestionCategory',
      { category: { name: { en: 'Fresh' }, category_type: 'info' } }
    ]);
    expect(runCommand.mock.calls[1]).toMatchObject(['reorderQuestions', { moved: [{ id: 'q1', from: 'ca' }] }]);
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'category', action: 'create', count: 1 }],
      ['adminQuestions_changed', { kind: 'question', action: 'move', count: 1 }]
    ]);
  });

  it('says that the new category needs a name, and a press gives focus to the field', async () => {
    render();
    await choose('q1', 'move');
    await click('admin-questions-move-new');
    const create = byTestId(document, 'admin-questions-move-create')!;
    expect(create.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(create.getAttribute('aria-describedby')!)?.textContent).toContain(
      `${Q}.move.nameMissing`
    );
    create.focus();
    await click('admin-questions-move-create');
    expect(document.activeElement).toBe(byTestId(document, 'admin-questions-move-new-name'));
    expect(runCommand).not.toHaveBeenCalled();
  });

  it('asks before a move that changes what the answers are used for, and undoes it on Cancel', async () => {
    const target = render();
    const ask = { type: 'failure', status: 409, data: { type: 'confirm', total: 4 } };
    runCommand.mockResolvedValue(ask);
    await choose('q3', 'move');
    await click('admin-questions-move-category');
    expect(openDialog()?.textContent).toContain(`${Q}.move.confirmBody{"total":4}`);
    expect(listed(target)).toEqual(['ca', 'q1', 'q3', 'cb', 'q2']);
    [...openDialog()!.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'common.cancel')!
      .click();
    await settle();
    expect(listed(target)).toEqual(['ca', 'q1', 'cb', 'q2', 'q3']);

    await choose('q3', 'move');
    await click('admin-questions-move-category');
    runCommand.mockResolvedValue({ ...SUCCESS, data: { type: 'reordered' } });
    await click('admin-questions-move-confirm');
    expect(runCommand.mock.lastCall?.[1]).toMatchObject({ confirmed: true, moved: [{ id: 'q3', from: 'cb' }] });
    expect(openDialog()).toBeUndefined();
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'move', count: 1 }]
    ]);
  });
});

describe('the actions on several questions', () => {
  it('publishes those that are ready, and says how many stay drafts', async () => {
    render({ questions: [...QUESTIONS, UNREADY] });
    await tickRows('q2', 'q3', 'q4');
    await expectNoAxeViolations(document.body);
    runCommand.mockResolvedValue({ ...SUCCESS, data: { type: 'done', notice: 'published', id: 'q2' } });
    await click('admin-questions-bulk-publish');
    expect(runCommand.mock.calls).toEqual([['setQuestionDraft', { id: 'q2', draft: false }]]);
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe(`${Q}.bulk.published{"count":1} ${Q}.bulk.notReady{"count":1}`);
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'publish', count: 1 }]
    ]);
  });

  it('says how many could not be changed', async () => {
    render();
    await tickRows('q1', 'q3');
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'done', notice: 'unpublished', id: 'q1' } });
    await click('admin-questions-bulk-unpublish');
    expect(refusal()).toBe(`${Q}.bulk.unpublished{"count":1} ${Q}.bulk.failed{"count":1}`);
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'unpublish', count: 1 }]
    ]);
  });

  it('says why every selected question cannot be published, or unpublished', async () => {
    render();
    await tickRows('q1', 'q3');
    const publish = byTestId(document, 'admin-questions-bulk-publish')!;
    expect(publish.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(publish.getAttribute('aria-describedby')!)?.textContent).toContain(
      `${Q}.bulk.allPublished`
    );
    await click('admin-questions-bulk-publish');
    expect(runCommand).not.toHaveBeenCalled();
    await tickRows('q1', 'q3', 'q2');
    const unpublish = byTestId(document, 'admin-questions-bulk-unpublish')!;
    expect(unpublish.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(unpublish.getAttribute('aria-describedby')!)?.textContent).toContain(
      `${Q}.bulk.allDrafts`
    );
  });

  it('deletes them once their number is typed', async () => {
    render();
    await tickRows('q1', 'q3');
    await click('admin-questions-bulk-delete');
    const dialog = openDialog()!;
    expect(dialog.textContent).toContain(`${Q}.bulk.deleteAnswers{"total":3}`);
    typePhrase(dialog, '2');
    runCommand.mockResolvedValue({ ...SUCCESS, data: { type: 'done', notice: 'questionsDeleted' } });
    reloadWith({ questions: [QUESTIONS[1]] });
    await click('admin-questions-delete-confirm');
    expect(runCommand.mock.calls).toEqual([['deleteQuestions', { ids: ['q1', 'q3'] }]]);
    expect(statusText()).toBe(`${Q}.bulk.deleted{"count":2}`);
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'delete', count: 2 }]
    ]);
  });
});

describe('the menu of a category', () => {
  it('offers its actions; only an empty one can be deleted', async () => {
    render();
    const items = await openMenu('cb');
    expect(Object.keys(items)).toEqual(['add-question', 'edit', 'visibility', 'up', 'down', 'delete']);
    expect(items['add-question'].getAttribute('href')).toBe('/route/AdminAppQuestionNew?category=cb');
    expect(items.edit.getAttribute('href')).toBe('/route/AdminAppQuestionCategory/cb');
    expect(items.delete.getAttribute('aria-disabled')).toBe('true');
    expect(items.delete.textContent).toContain(`${Q}.category.notEmpty`);
  });

  it('asks before unpublishing it, stating how many questions are hidden', async () => {
    render();
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { notice: 'categoryUnpublished', id: 'cb', count: 1 } });
    await choose('cb', 'visibility');
    expect(openDialog()?.textContent).toContain(`${Q}.unpublish.categoryBody{"count":1}`);
    await expectNoAxeViolations(document.body);
    await click('admin-questions-unpublish-category-confirm');
    expect(runCommand.mock.calls).toEqual([['setQuestionCategoryDraft', { id: 'cb', draft: true }]]);
    expect(statusText()).toBe(`${Q}.unpublish.categoryDone{"category":"Category cb"}`);
    expect(document.activeElement).toBe(menuOf('cb'));
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'category', action: 'unpublish', count: 1 }]
    ]);
  });

  it('keeps a refused publish inside its dialog', async () => {
    render({ categories: [CATEGORIES[0], category('ca', 1, { draft: true })] });
    runCommand.mockResolvedValueOnce({
      type: 'failure',
      status: 422,
      data: { type: 'notReady', reasons: [{ code: 'questionsNotReady', questionIds: ['q1'] }] }
    });
    await choose('ca', 'visibility');
    await click('admin-questions-publish-category-confirm');
    expect(openDialog()?.textContent).toContain(`${Q}.publish.refused`);
    expect(openDialog()?.textContent).toContain('Question q1');
    expect(context.track).not.toHaveBeenCalled();
  });

  it('deletes an empty one, and gives focus to the title', async () => {
    render({ categories: [...CATEGORIES, category('cc', 3)] });
    runCommand.mockResolvedValueOnce({ ...SUCCESS, data: { type: 'done', notice: 'categoryDeleted', id: 'cc' } });
    await choose('cc', 'delete');
    await expectNoAxeViolations(document.body);
    reloadWith({});
    await click('admin-questions-delete-category-confirm');
    expect(statusText()).toBe(`${Q}.delete.categoryDone{"category":"Category cc"}`);
    expect(document.activeElement?.tagName).toBe('H1');
    expect(context.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'category', action: 'delete', count: 1 }]
    ]);
  });

  it('deletes an empty one, and explains when it gained a question meanwhile', async () => {
    const categories = [...CATEGORIES, category('cc', 3)];
    render({ categories });
    runCommand.mockResolvedValueOnce({ type: 'failure', status: 422, data: { type: 'refused', reason: 'inUse' } });
    await choose('cc', 'delete');
    reloadWith({ categories, questions: [...QUESTIONS, question('q5', 'cc')] });
    await click('admin-questions-delete-category-confirm');
    expect(openDialog()).toBeUndefined();
    expect(refusal()).toBe(`${Q}.delete.categoryBlockedBody{"count":1}`);
    expect(context.track).not.toHaveBeenCalled();
  });
});

describe('importing and exporting on the questions list page', () => {
  it('keeps Import enabled and disables Export with its reason while the project has no category', async () => {
    const target = render({ categories: [], questions: [] });
    const importButton = byTestId(target, 'admin-questions-import') as HTMLButtonElement;
    expect(importButton.getAttribute('aria-disabled')).toBeNull();
    const exportButton = byTestId(target, 'admin-questions-export') as HTMLButtonElement;
    expect(exportButton.getAttribute('aria-disabled')).toBe('true');
    exportButton.click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(runCommand).not.toHaveBeenCalled();
    await expectNoAxeViolations(target);
  });

  it('opens the import dialog from Import and returns focus to Import when it closes', async () => {
    const target = render();
    const importButton = byTestId(target, 'admin-questions-import') as HTMLButtonElement;
    importButton.focus();
    importButton.click();
    await settle();
    const dialog = byTestId(document, 'admin-import-dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(openDialog()).toBe(dialog);
    await vi.waitFor(() => expect(document.activeElement).toBe(byTestId(dialog, 'admin-import-file')));
    await expectNoAxeViolations(document.body);
    byTestId(dialog, 'admin-import-cancel')!.click();
    await settle();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(importButton);
  });

  it('opens the export dialog from Export, which reads the export, and returns focus to Export when it closes', async () => {
    const target = render();
    stubCommands({ exportRows: exportedReply(0) });
    const exportButton = byTestId(target, 'admin-questions-export') as HTMLButtonElement;
    exportButton.focus();
    exportButton.click();
    await settle();
    const dialog = byTestId(document, 'admin-export-dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(runCommand.mock.calls.map(([name]) => name)).toEqual(['exportRows']);
    expect(dialog.textContent).toContain('adminApp.import.export.scope{"categories":2,"questions":3}');
    await expectNoAxeViolations(document.body);
    dialog.querySelector<HTMLButtonElement>(`button[aria-label="${CLOSE_DIALOG}"]`)!.click();
    await settle();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(exportButton);
  });

  it('reloads the list once an import is saved and says so in the page banner', async () => {
    const fixture = importFixture();
    const target = render();
    stubCommands({
      checkImport: checkedReply(fixture),
      commitImport: importedReply({ created: 2, updated: 1 })
    });
    byTestId(target, 'admin-questions-import')!.click();
    await settle();
    const dialog = byTestId(document, 'admin-import-dialog') as HTMLDialogElement;
    const input = byTestId(dialog, 'admin-import-file') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [jsonFile(editedDocument(fixture.exported, shortenFirst))],
      configurable: true
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    byTestId(dialog, 'admin-import-check')!.click();
    const commit = await vi.waitFor(() => {
      flushSync();
      const button = byTestId(dialog, 'admin-import-commit') as HTMLButtonElement | null;
      expect(button?.getAttribute('aria-disabled')).toBeNull();
      return button!;
    });
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    commit.click();
    await vi.waitFor(() => {
      flushSync();
      expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
      expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
        'adminApp.import.result.pageBanner{"created":2,"updated":1}'
      );
    });
    expect(runCommand.mock.calls.map(([name]) => name)).toEqual(['checkImport', 'commitImport']);
    expect(dialog.open).toBe(true);
    expect(byTestId(dialog, 'admin-import-result')).not.toBeNull();
  });

  it('says in the page banner which file was exported, with the images it left out', async () => {
    const target = render();
    stubCommands({ exportRows: exportedReply(2) });
    byTestId(target, 'admin-questions-export')!.focus();
    byTestId(target, 'admin-questions-export')!.click();
    await settle();
    const dialog = byTestId(document, 'admin-export-dialog') as HTMLDialogElement;
    await vi.waitFor(() => {
      flushSync();
      expect(byTestId(dialog, 'admin-export-images-omitted')).not.toBeNull();
    });
    byTestId(dialog, 'admin-export-download')!.click();
    await vi.waitFor(() => {
      flushSync();
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
      expect(dialog.open).toBe(false);
    });
    const fileName = mocks.downloadBlob.mock.calls[0][1] as string;
    const { question_categories, questions } = importFixture().exported;
    expect(fileName).toMatch(/\.xlsx$/);
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `adminApp.import.export.done${JSON.stringify({ fileName, categories: question_categories.length, questions: questions.length })} adminApp.import.export.doneImages{"count":2}`
    );
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-export'));
  });
});
