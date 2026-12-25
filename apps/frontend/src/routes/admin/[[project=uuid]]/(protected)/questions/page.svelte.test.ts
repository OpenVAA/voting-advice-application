/**
 * The questions list page, mounted for real against fake contexts: Add category as the one main action and in the empty state, Add question then Edit category per header, Add question in an empty category's empty state, each question's name a link to its editor, the created banner; the categories in stored order with the total line, the filters shown by what the project holds and the constituency options narrowed by the chosen election, the filtered total and Clear filters, a submit navigating to the serialized filters, and the empty, no-result, load-failure and counts-failure states, each without an axe violation.
 *
 * Deleting: one Delete per row and one Delete category per header, each always enabled and described by its name; the delete-question dialog naming the answer counts, asking for the external id and offering Unpublish instead; with unknown counts a dialog that can only unpublish or close, while a question with no count entry has no answers; a category that still holds questions explained in a dialog with one Close; an empty category deleted through its dialog; focus placed on the category or next heading, or the total line after a question delete and Add category after the last category's; a `inUse` refusal in the alert banner; axe clean with each dialog open.
 *
 * Reordering: Reorder questions, absent with no category and disabled with its reason while a filter is set; reorder mode without the filters, the total line, Add category, any action or a name link, with the instructions, Save order disabled while nothing has moved, focus on the first category's Move down and axe clean; a move by button or by drop shown at once, announced and followed by focus; Save order posting the whole order once, holding every control while pending, then ending reorder mode; a failed or unreadable answer and a stale refusal keeping the arrangement in an alert, the stale one with Reload questions; Discard new order without a dialog; the leave guard's dialog and the browser's own unload prompt only while the order is changed.
 *
 * Publishing: one toggle per question row and per category header whose label and icon follow the state; a draft that is not ready keeps a focusable, disabled Publish described by its readiness line; a question's outcome announced after the list reloads with focus kept on the toggle, or moved to the category heading when a filter takes the question out of the list; refusals in an alert banner; the category dialogs stating their consequence, posting the change, and keeping a refusal inside the dialog; axe clean with the toggles and with each dialog open.
 *
 * Importing and exporting: Import and Export after Add category as normal buttons with their icons; Export disabled with its reason while the project has no category; each dialog opened from its button and focus returned there on close; a saved import reloading the list once and stated in the page banner; an export's file, counts and left-out images in the page banner; axe clean in each state.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  checkedReply,
  editedDocument,
  importedReply,
  importFixture,
  jsonFile,
  renameFirst
} from '#lib/admin/questions/import/fixtures/importFiles.ts';
import { EMPTY_QUESTION_LIST_QUERY, serializeQuestionListQuery } from '#lib/admin/questions/listQuery.ts';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type * as WriteExportFile from '#lib/admin/collections/import/writeExportFile.ts';
import type { QuestionListQuery } from '#lib/admin/questions/listQuery.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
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
  /** The callbacks the page registered with `beforeNavigate`. */
  navigationGuards: [] as Array<(navigation: unknown) => void>,
  /** The enhance callback of each enhanced form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>,
  downloadBlob: vi.fn()
}));

installResizeObserver();

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (guard: (navigation: unknown) => void) => mocks.navigationGuards.push(guard),
  goto: mocks.goto,
  refreshAll: mocks.refreshAll
}));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return mocks.url;
    }
  }
}));
vi.mock('$app/forms', () => ({
  applyAction: vi.fn(),
  deserialize: (text: string) => JSON.parse(text),
  enhance: (form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.enhanced.push({ form, submit });
    return { destroy: () => undefined };
  }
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
  query?: Partial<QuestionListQuery>;
  categories?: Array<AdminQuestionCategoryRow>;
  questions?: Array<AdminQuestionRow>;
  counts?: Record<string, { candidates: number; organizations: number }> | null;
  elections?: Array<{ id: string; name: string; constituencyIds: Array<string> }>;
  constituencies?: Array<{ id: string; name: string }>;
  error?: boolean;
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
  mocks.enhanced.length = 0;
  mocks.navigationGuards.length = 0;
  mocks.url = new URL('http://localhost/admin/questions');
  vi.unstubAllGlobals();
});

/** The page's data for an input: its own load's, and the elections and constituencies as the root layout reads them. */
function dataOf(input: PageInput = {}) {
  const elections = input.elections ?? [{ id: EL_1, name: 'Election one', constituencyIds: [CO_1] }];
  return {
    categories: input.categories ?? CATEGORIES,
    questions: input.questions ?? QUESTIONS,
    counts: input.counts === undefined ? { q1: { candidates: 1, organizations: 2 } } : input.counts,
    error: input.error ?? false,
    electionData: elections.map(({ id, name }) => ({ id, name, constituencyGroupIds: [`group-${id}`] })),
    constituencyData: {
      groups: elections.map(({ id, constituencyIds }) => ({ id: `group-${id}`, constituencyIds })),
      constituencies: input.constituencies ?? []
    }
  };
}

/** The address the page is opened at: the input's filters and its `?created=`. */
function urlOf(input: PageInput): URL {
  const params = new URLSearchParams(serializeQuestionListQuery({ ...EMPTY_QUESTION_LIST_QUERY, ...input.query }));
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

function sectionIds(root: ParentNode): Array<string | undefined> {
  return [...root.querySelectorAll<HTMLElement>('[data-testid="admin-questions-category"]')].map(
    (section) => section.dataset.categoryId
  );
}

function clearLinks(root: ParentNode): Array<HTMLAnchorElement> {
  return [...root.querySelectorAll<HTMLAnchorElement>('a')].filter(
    (link) => link.textContent?.trim() === 'adminApp.common.filters.clear'
  );
}

const Q = 'adminApp.questions';

describe('the questions list page', () => {
  it('lists the categories in stored order with the total line and the always-mounted page banner', async () => {
    const target = render();
    expect(sectionIds(target)).toEqual(['ca', 'cb']);
    expect(byTestId(target, 'admin-questions-total')?.textContent?.trim()).toBe(
      `${Q}.list.total{"count":3,"categories":2}`
    );
    expect(byTestId(target, 'admin-questions-total')?.getAttribute('aria-live')).toBe('polite');
    expect(byTestId(target, 'admin-questions-status')).not.toBeNull();
    expect(target.querySelectorAll('[data-testid="admin-questions-row"]').length).toBe(3);
    expect(target.textContent).toContain(`${Q}.intro`);
    await expectNoAxeViolations(target);
  });

  it('offers Add category as the one main action, linking to the new-category page', async () => {
    const target = render();
    const add = byTestId(target, 'admin-questions-add-category') as HTMLAnchorElement;
    expect(add.tagName).toBe('A');
    expect(add.getAttribute('href')).toBe('/route/AdminAppQuestionCategoryNew');
    expect(add.textContent?.trim()).toBe(`${Q}.actions.addCategory`);
    expect(
      add.compareDocumentPosition(byTestId(target, 'admin-questions-filters')!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    await expectNoAxeViolations(target);
  });

  it('gives each category header Add question first, then Edit category, each described by its heading, before its publish toggle', async () => {
    const target = render();
    const section = target.querySelector<HTMLElement>('[data-category-id="cb"]')!;
    const add = byTestId(section, 'admin-questions-category-add-question') as HTMLAnchorElement;
    expect(add.tagName).toBe('A');
    expect(add.getAttribute('href')).toBe('/route/AdminAppQuestionNew?category=cb');
    expect(add.textContent?.trim()).toBe(`${Q}.editor.addQuestion`);
    expect(add.getAttribute('aria-describedby')).toBe('cb-heading');
    expect(add.parentElement?.firstElementChild).toBe(add);
    const edit = byTestId(section, 'admin-questions-category-edit') as HTMLAnchorElement;
    expect(add.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(edit.tagName).toBe('A');
    expect(edit.getAttribute('href')).toBe('/route/AdminAppQuestionCategory/cb');
    expect(edit.textContent?.trim()).toBe(`${Q}.category.edit`);
    expect(edit.getAttribute('aria-describedby')).toBe('cb-heading');
    const toggle = byTestId(section, 'admin-questions-category-visibility')!;
    expect(edit.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(target.querySelectorAll('[data-testid="admin-questions-category-edit"]').length).toBe(2);
    expect(target.querySelectorAll('[data-testid="admin-questions-category-add-question"]').length).toBe(2);
    await expectNoAxeViolations(target);
  });

  it("links each question's name to its editor, inside the span that names the row", async () => {
    const target = render();
    const links = [...target.querySelectorAll<HTMLAnchorElement>('[data-testid="admin-questions-row-edit"]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/route/AdminAppQuestion/q1',
      '/route/AdminAppQuestion/q2',
      '/route/AdminAppQuestion/q3'
    ]);
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Question q1', 'Question q2', 'Question q3']);
    expect(links[0].tagName).toBe('A');
    expect(links[0].className).toContain('link');
    expect(links[0].parentElement?.id).toBe('q1-name');
    await expectNoAxeViolations(target);
  });

  it('offers Add question in an empty category, linking to the new-question page with the category chosen', async () => {
    const target = render({ categories: [...CATEGORIES, category('cc', 3)] });
    const section = target.querySelector<HTMLElement>('[data-category-id="cc"]')!;
    expect(section.textContent).toContain(`${Q}.category.empty`);
    const add = byTestId(section, 'admin-questions-category-empty-add-question') as HTMLAnchorElement;
    expect(add.tagName).toBe('A');
    expect(add.getAttribute('href')).toBe('/route/AdminAppQuestionNew?category=cc');
    expect(add.textContent?.trim()).toBe(`${Q}.editor.addQuestion`);
    expect(add.getAttribute('aria-describedby')).toBe('cc-heading');
    expect(target.querySelectorAll('[data-testid="admin-questions-category-empty-add-question"]').length).toBe(1);
    await expectNoAxeViolations(target);
  });

  it('announces a category a create has just named, then takes the parameter out of the address', async () => {
    vi.useFakeTimers();
    const target = render({ created: 'ca', query: { status: 'draft' } });
    await tick();
    flushSync();
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.category.created{"category":"Category ca"}`
    );
    vi.runAllTimers();
    vi.useRealTimers();
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    const [url, options] = mocks.goto.mock.calls[0];
    expect(String(url)).toBe('http://localhost/admin/questions?status=draft');
    expect(options).toMatchObject({ replace: true, shallow: true });
  });

  it('drops a `?created=` that names no loaded category without a banner', async () => {
    vi.useFakeTimers();
    const target = render({ created: 'gone' });
    await tick();
    flushSync();
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe('');
    vi.runAllTimers();
    vi.useRealTimers();
    expect(String(mocks.goto.mock.calls[0][0])).toBe('http://localhost/admin/questions');
  });

  it('offers neither Add category nor the filters when the list could not be read', () => {
    const target = render({ error: true });
    expect(byTestId(target, 'admin-questions-add-category')).toBeNull();
  });

  it('offers the answered-by, category-type and status filters, each with Any first, and Apply', () => {
    const target = render();
    const form = byTestId(target, 'admin-questions-filters') as HTMLFormElement;
    expect(form.tagName).toBe('FORM');
    expect(form.getAttribute('method')?.toUpperCase()).toBe('GET');
    for (const [id, values] of [
      ['admin-questions-filter-entity-type', ['', 'candidate', 'organization']],
      ['admin-questions-filter-category-type', ['', 'opinion', 'info']],
      ['admin-questions-filter-status', ['', 'visible', 'hidden', 'draft']]
    ] as const) {
      const select = byTestId(target, id) as HTMLSelectElement;
      expect([...select.options].map((option) => option.value)).toEqual(values);
      expect(select.options[0].textContent?.trim()).toBe('adminApp.common.filters.any');
    }
    expect(byTestId(target, 'admin-questions-filters-apply')?.textContent?.trim()).toBe(
      'adminApp.common.filters.apply'
    );
    expect(clearLinks(target)).toEqual([]);
  });

  it('shows the election filter only with more than one election and the constituency filter only with constituencies', () => {
    const single = render();
    expect(byTestId(single, 'admin-questions-filter-election')).toBeNull();
    expect(byTestId(single, 'admin-questions-filter-constituency')).toBeNull();
    const both = render({
      elections: [
        { id: EL_1, name: 'Election one', constituencyIds: [CO_1] },
        { id: EL_2, name: 'Election two', constituencyIds: [CO_2] }
      ],
      constituencies: [
        { id: CO_1, name: 'North' },
        { id: CO_2, name: 'South' }
      ]
    });
    expect(byTestId(both, 'admin-questions-filter-election')).not.toBeNull();
    expect(byTestId(both, 'admin-questions-filter-constituency')).not.toBeNull();
  });

  it('narrows the constituency options to the chosen election', () => {
    const target = render({
      elections: [
        { id: EL_1, name: 'Election one', constituencyIds: [CO_1] },
        { id: EL_2, name: 'Election two', constituencyIds: [CO_2] }
      ],
      constituencies: [
        { id: CO_1, name: 'North' },
        { id: CO_2, name: 'South' }
      ]
    });
    const election = byTestId(target, 'admin-questions-filter-election') as HTMLSelectElement;
    function constituency(): HTMLSelectElement {
      return byTestId(target, 'admin-questions-filter-constituency') as HTMLSelectElement;
    }
    expect([...constituency().options].map((option) => option.value)).toEqual(['', CO_1, CO_2]);
    election.value = EL_2;
    election.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect([...constituency().options].map((option) => option.value)).toEqual(['', CO_2]);
  });

  it('navigates to the serialized filters on submit', () => {
    const target = render();
    const status = byTestId(target, 'admin-questions-filter-status') as HTMLSelectElement;
    status.value = 'draft';
    const categoryType = byTestId(target, 'admin-questions-filter-category-type') as HTMLSelectElement;
    categoryType.value = 'opinion';
    const form = byTestId(target, 'admin-questions-filters') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    expect(mocks.goto.mock.calls[0][0]).toBe('/admin/questions?categoryType=opinion&status=draft');
  });

  it('says how many are shown under a filter and offers Clear filters', async () => {
    const target = render({ query: { status: 'draft' } });
    expect(sectionIds(target)).toEqual(['cb']);
    expect(byTestId(target, 'admin-questions-total')?.textContent?.trim()).toBe(`${Q}.list.shown{"shown":1,"total":3}`);
    expect((byTestId(target, 'admin-questions-filter-status') as HTMLSelectElement).value).toBe('draft');
    const [clear] = clearLinks(target);
    expect(clear.getAttribute('href')).toBe('/admin/questions');
    await expectNoAxeViolations(target);
  });

  it('says nothing matches when the filters match no question, with Clear filters', async () => {
    const target = render({
      query: { entityType: 'organization' },
      questions: [question('q1', 'ca', { entity_type: ['candidate'] })],
      categories: [category('ca', 1)]
    });
    expect(sectionIds(target)).toEqual([]);
    const noResult = byTestId(target, 'admin-questions-no-result');
    expect(noResult?.textContent).toContain(`${Q}.list.noResults`);
    expect(clearLinks(noResult!).length).toBe(1);
    await expectNoAxeViolations(target);
  });

  it('says the project has no categories yet, with Add category', async () => {
    const target = render({ categories: [], questions: [] });
    const empty = byTestId(target, 'admin-questions-empty');
    expect(empty?.textContent).toContain(`${Q}.list.empty`);
    const action = [...empty!.querySelectorAll('a')].find(
      (link) => link.textContent?.trim() === `${Q}.actions.addCategory`
    );
    expect(action?.getAttribute('href')).toBe('/route/AdminAppQuestionCategoryNew');
    expect(byTestId(target, 'admin-questions-add-category')).not.toBeNull();
    expect(sectionIds(target)).toEqual([]);
    expect(byTestId(target, 'admin-questions-total')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('shows only the load failure when the questions could not be read', async () => {
    const target = render({ error: true, categories: [], questions: [], counts: null });
    expect(byTestId(target, 'admin-questions-load-failed')?.textContent).toContain(`${Q}.list.loadFailed`);
    expect(byTestId(target, 'admin-questions-filters')).toBeNull();
    expect(byTestId(target, 'admin-questions-total')).toBeNull();
    expect(byTestId(target, 'admin-questions-empty')).toBeNull();
    expect(byTestId(target, 'admin-questions-status')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('shows the list with an alert when the answer counts could not be read', () => {
    const target = render({ counts: null });
    const alert = byTestId(target, 'admin-questions-counts-failed');
    expect(alert?.textContent).toContain(`${Q}.list.countsFailed`);
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(sectionIds(target)).toEqual(['ca', 'cb']);
    expect(target.textContent).toContain(`${Q}.answers.unavailable`);
  });
});

/** The question rows' toggles by question id. */
function rowToggle(root: ParentNode, id: string): HTMLButtonElement {
  const toggle = root.querySelector<HTMLButtonElement>(
    `[id="${id}-visibility"][data-testid="admin-questions-row-visibility"]`
  );
  if (!toggle) throw new Error(`no toggle for ${id}`);
  return toggle;
}

function categoryToggle(root: ParentNode, id: string): HTMLButtonElement {
  const toggle = root.querySelector<HTMLButtonElement>(
    `[data-category-id="${id}"] [data-testid="admin-questions-category-visibility"]`
  );
  if (!toggle) throw new Error(`no category toggle for ${id}`);
  return toggle;
}

/** Submit a question's toggle through its enhance callback with the answer, the update replacing the data. */
async function submitToggle(
  id: string,
  result: unknown,
  next?: PageInput
): Promise<{ update: ReturnType<typeof vi.fn> }> {
  const entry = mocks.enhanced.find(
    ({ form }) => form.querySelector<HTMLInputElement>('input[name="id"]')?.value === id
  );
  if (!entry) throw new Error(`no enhanced form for ${id}`);
  const update = vi.fn(async () => {
    if (next) props.data = dataOf(next);
  });
  rowToggle(document, id).focus();
  const callback = (await entry.submit({ cancel: () => undefined, formElement: entry.form })) as (input: {
    result: unknown;
    update: typeof update;
  }) => Promise<void>;
  await callback({ result, update });
  await tick();
  flushSync();
  return { update };
}

/** Answer the category action's posts with this result. */
function stubFetch(result: unknown) {
  const fetchMock = vi.fn(async () => ({ text: async () => JSON.stringify(result) }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await tick();
    await Promise.resolve();
  }
  flushSync();
}

const READY_DRAFT = question('q2', 'cb', { draft: true });
const UNREADY_DRAFT = question('q4', 'cb', { draft: true, sort_order: 3, name: { en: 'Unready' } });

describe('publishing on the questions list page', () => {
  it('gives each row one secondary toggle described by its name: Publish for a draft, Unpublish otherwise', async () => {
    const target = render();
    const draft = rowToggle(target, 'q2');
    expect(draft.textContent?.trim()).toBe(`${Q}.publish.question`);
    expect(draft.className).toContain('secondary');
    expect(draft.getAttribute('aria-describedby')).toBe('q2-name');
    expect(draft.getAttribute('aria-disabled')).toBeNull();
    const published = rowToggle(target, 'q3');
    expect(published.textContent?.trim()).toBe(`${Q}.unpublish.question`);
    expect(target.querySelectorAll('[data-testid="admin-questions-row-visibility"]').length).toBe(3);
    await expectNoAxeViolations(target);
  });

  it('keeps a not-ready draft’s Publish focusable, disabled and described by its readiness line', async () => {
    const target = render({ questions: [...QUESTIONS, UNREADY_DRAFT] });
    const toggle = rowToggle(target, 'q4');
    expect(toggle.getAttribute('aria-disabled')).toBe('true');
    expect(toggle.disabled).toBe(false);
    expect(toggle.getAttribute('aria-describedby')?.split(' ')).toEqual(['q4-readiness', 'q4-name']);
    expect(target.querySelector('[id="q4-readiness"]')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('gives each category one toggle described by its heading, disabled with its readiness line when not ready', async () => {
    const target = render({
      categories: [category('ca', 1, { draft: true }), category('cb', 2, { draft: true, name: { en: 'B' } })],
      questions: [question('q1', 'ca')]
    });
    const ready = categoryToggle(target, 'ca');
    expect(ready.textContent?.trim()).toBe(`${Q}.category.publish`);
    expect(ready.getAttribute('aria-describedby')).toBe('ca-heading');
    expect(ready.getAttribute('aria-disabled')).toBeNull();
    const unready = categoryToggle(target, 'cb');
    expect(unready.getAttribute('aria-disabled')).toBe('true');
    expect(unready.getAttribute('aria-describedby')?.split(' ')).toEqual(['cb-readiness', 'cb-heading']);
    const published = render();
    expect(categoryToggle(published, 'ca').textContent?.trim()).toBe(`${Q}.category.unpublish`);
  });

  it('announces a published question once the list has reloaded and keeps focus on the same toggle, now Unpublish', async () => {
    const target = render({ categories: [category('ca', 1), category('cb', 2, { draft: true })] });
    const toggle = rowToggle(target, 'q2');
    const { update } = await submitToggle(
      'q2',
      { type: 'success', status: 200, data: { type: 'done', notice: 'publishedHidden', id: 'q2' } },
      {
        categories: [category('ca', 1), category('cb', 2, { draft: true })],
        questions: [question('q1', 'ca'), { ...READY_DRAFT, draft: false }, question('q3', 'cb', { sort_order: 2 })]
      }
    );
    expect(update).toHaveBeenCalledTimes(1);
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.publish.questionDoneHidden{"question":"Question q2"}`
    );
    expect(rowToggle(target, 'q2')).toBe(toggle);
    expect(toggle.textContent?.trim()).toBe(`${Q}.unpublish.question`);
    expect(document.activeElement).toBe(toggle);
  });

  it('posts a toggle to an action address that keeps the filters, so the list it lands on is the filtered one', () => {
    const plain = render();
    expect(rowToggle(plain, 'q2').closest('form')?.getAttribute('action')).toBe('?/setQuestionDraft');
    const filtered = render({ query: { status: 'draft', categoryType: 'opinion' } });
    expect(rowToggle(filtered, 'q2').closest('form')?.getAttribute('action')).toBe(
      '?categoryType=opinion&status=draft&/setQuestionDraft'
    );
  });

  it('moves focus to the category heading and says so when a filter takes the question out of the list', async () => {
    const target = render({ query: { status: 'draft' }, questions: [...QUESTIONS, UNREADY_DRAFT] });
    await submitToggle(
      'q2',
      { type: 'success', status: 200, data: { type: 'done', notice: 'published', id: 'q2' } },
      {
        query: { status: 'draft' },
        questions: [
          question('q1', 'ca'),
          { ...READY_DRAFT, draft: false },
          question('q3', 'cb', { sort_order: 2 }),
          UNREADY_DRAFT
        ]
      }
    );
    expect(target.querySelector('[id="q2-visibility"]')).toBeNull();
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.publish.questionDone{"question":"Question q2"} ${Q}.list.leftFilter`
    );
    expect(document.activeElement).toBe(target.querySelector('[id="cb-heading"]'));
  });

  it('moves focus to the total line when the category is no longer listed either', async () => {
    const target = render({ query: { status: 'draft' } });
    await submitToggle(
      'q2',
      { type: 'success', status: 200, data: { type: 'done', notice: 'published', id: 'q2' } },
      {
        query: { status: 'draft' },
        questions: [question('q1', 'ca'), { ...READY_DRAFT, draft: false }, question('q3', 'cb', { sort_order: 2 })]
      }
    );
    const total = byTestId(target, 'admin-questions-total');
    expect(total?.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(total);
  });

  it('shows a not-ready refusal in an alert banner with the reasons, and a failed write as not saved', async () => {
    const target = render();
    await submitToggle('q2', {
      type: 'failure',
      status: 422,
      data: { type: 'notReady', reasons: [{ code: 'nameMissing', locales: ['fi'] }] }
    });
    const alert = byTestId(target, 'admin-questions-refused');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent).toContain(`${Q}.publish.refused`);
    expect(alert?.textContent).toContain('Question q2');
    expect(alert?.textContent).toContain(`${Q}.readiness.nameMissing`);
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe('');
    await submitToggle('q2', { type: 'failure', status: 409, data: { type: 'changed' } });
    expect(byTestId(target, 'admin-questions-refused')?.textContent).toContain(`${Q}.errors.writeFailed`);
    expect(mocks.refreshAll).not.toHaveBeenCalled();
  });

  it('asks before publishing a category, stating how many questions become visible and how many drafts stay hidden', async () => {
    const target = render({ categories: [category('ca', 1), category('cb', 2, { draft: true })] });
    const fetchMock = stubFetch({
      type: 'success',
      status: 200,
      data: { type: 'done', notice: 'categoryPublished', id: 'cb', count: 1 }
    });
    categoryToggle(target, 'cb').click();
    await settle();
    const dialog = [...document.querySelectorAll('dialog')].find((element) => element.open);
    expect(dialog?.textContent).toContain(`${Q}.publish.categoryTitle{"category":"Category cb"}`);
    expect(dialog?.textContent).toContain(`${Q}.publish.categoryBody{"count":1}`);
    expect(dialog?.textContent).toContain(`${Q}.publish.categoryDraftsStay{"drafts":1}`);
    await expectNoAxeViolations(document.body);

    byTestId(document, 'admin-questions-publish-category-confirm')!.click();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: FormData }];
    expect(url).toBe('?/setCategoryDraft');
    expect(init.body.get('id')).toBe('cb');
    expect(init.body.get('draft')).toBe('false');
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.publish.categoryDone{"category":"Category cb","count":1}`
    );
    expect(dialog?.open).toBe(false);
  });

  it('keeps a refused category publish inside the dialog', async () => {
    const target = render({ categories: [category('ca', 1), category('cb', 2, { draft: true })] });
    stubFetch({
      type: 'failure',
      status: 422,
      data: { type: 'notReady', reasons: [{ code: 'questionsNotReady', questionIds: ['q3'] }] }
    });
    categoryToggle(target, 'cb').click();
    await settle();
    byTestId(document, 'admin-questions-publish-category-confirm')!.click();
    await settle();
    const dialog = [...document.querySelectorAll('dialog')].find((element) => element.open);
    expect(dialog).toBeDefined();
    expect(dialog?.textContent).toContain(`${Q}.publish.refused`);
    expect(dialog?.textContent).toContain('Question q3');
    expect(mocks.refreshAll).not.toHaveBeenCalled();
  });

  it('asks before unpublishing a category and posts draft true', async () => {
    const target = render();
    const fetchMock = stubFetch({
      type: 'success',
      status: 200,
      data: { type: 'done', notice: 'categoryUnpublished', id: 'cb', count: 1 }
    });
    categoryToggle(target, 'cb').click();
    await settle();
    const dialog = [...document.querySelectorAll('dialog')].find((element) => element.open);
    expect(dialog?.textContent).toContain(`${Q}.unpublish.categoryTitle{"category":"Category cb"}`);
    expect(dialog?.textContent).toContain(`${Q}.unpublish.categoryBody{"count":1}`);
    await expectNoAxeViolations(document.body);
    byTestId(document, 'admin-questions-unpublish-category-confirm')!.click();
    await settle();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, { body: FormData }];
    expect(init.body.get('draft')).toBe('true');
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.unpublish.categoryDone{"category":"Category cb"}`
    );
  });
});

function rowDelete(root: ParentNode, id: string): HTMLButtonElement {
  const button = root.querySelector<HTMLButtonElement>(
    `[aria-describedby="${id}-name"][data-testid="admin-questions-row-delete"]`
  );
  if (!button) throw new Error(`no delete for ${id}`);
  return button;
}

function categoryDelete(root: ParentNode, id: string): HTMLButtonElement {
  const button = root.querySelector<HTMLButtonElement>(
    `[data-category-id="${id}"] [data-testid="admin-questions-category-delete"]`
  );
  if (!button) throw new Error(`no category delete for ${id}`);
  return button;
}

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

const ALL_COUNTS = {
  q1: { candidates: 1, organizations: 2 },
  q2: { candidates: 0, organizations: 0 },
  q3: { candidates: 3, organizations: 1 }
};

describe('deleting on the questions list page', () => {
  it('gives each row a warning Delete and each header a warning Delete category, always enabled and described by the name', async () => {
    const target = render({ counts: ALL_COUNTS });
    const row = rowDelete(target, 'q3');
    expect(row.textContent?.trim()).toBe(`${Q}.delete.question`);
    expect(row.className).toContain('warning');
    expect(row.getAttribute('aria-disabled')).toBeNull();
    expect(target.querySelectorAll('[data-testid="admin-questions-row-delete"]').length).toBe(3);
    const header = categoryDelete(target, 'cb');
    expect(header.textContent?.trim()).toBe(`${Q}.category.delete`);
    expect(header.className).toContain('warning');
    expect(header.getAttribute('aria-describedby')).toBe('cb-heading');
    expect(header.getAttribute('aria-disabled')).toBeNull();
    expect(header.disabled).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('asks before deleting a question, naming its answers and the phrase, and deletes it once the external id is typed', async () => {
    const target = render({ counts: ALL_COUNTS });
    const fetchMock = stubFetch({
      type: 'success',
      status: 200,
      data: { type: 'done', notice: 'questionDeleted', id: 'q3' }
    });
    reloadWith({ counts: ALL_COUNTS, questions: [question('q1', 'ca'), question('q2', 'cb', { draft: true })] });
    rowDelete(target, 'q3').click();
    await settle();
    const dialog = openDialog();
    expect(dialog?.textContent).toContain(`${Q}.delete.questionTitle{"question":"Question q3"}`);
    expect(dialog?.textContent).toContain(`${Q}.delete.questionAnswers{"total":4,"candidates":3,"parties":1}`);
    expect(dialog?.textContent).toContain(`${Q}.delete.unpublishOffer`);
    expect(byTestId(dialog!, 'admin-questions-delete-unpublish-instead')).not.toBeNull();
    expect(dialog?.textContent).toContain('ext-q3');
    const confirm = byTestId(dialog!, 'admin-questions-delete-confirm') as HTMLButtonElement;
    expect(confirm.textContent?.trim()).toBe(`${Q}.delete.questionConfirm`);
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);

    typePhrase(dialog!, 'ext-q');
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    typePhrase(dialog!, 'ext-q3');
    expect(confirm.getAttribute('aria-disabled')).toBeNull();
    confirm.click();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: FormData }];
    expect(url).toBe('?/deleteQuestion');
    expect(init.body.get('id')).toBe('q3');
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(dialog?.open).toBe(false);
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.delete.questionDone{"question":"Question q3"}`
    );
    expect(document.activeElement).toBe(target.querySelector('[id="cb-heading"]'));
  });

  it('uses the default-locale name as the phrase when the question has no external id', async () => {
    const target = render({
      counts: ALL_COUNTS,
      questions: [question('q1', 'ca'), question('q3', 'cb', { external_id: null })]
    });
    rowDelete(target, 'q3').click();
    await settle();
    const dialog = openDialog();
    const confirm = byTestId(dialog!, 'admin-questions-delete-confirm') as HTMLButtonElement;
    typePhrase(dialog!, 'Question q3');
    expect(confirm.getAttribute('aria-disabled')).toBeNull();
  });

  it('moves focus to the total line after a delete when a filter leaves its category unlisted', async () => {
    const target = render({ counts: ALL_COUNTS, query: { status: 'draft' } });
    stubFetch({ type: 'success', status: 200, data: { type: 'done', notice: 'questionDeleted', id: 'q2' } });
    reloadWith({
      counts: ALL_COUNTS,
      query: { status: 'draft' },
      questions: [question('q1', 'ca'), question('q3', 'cb', { sort_order: 2 })]
    });
    rowDelete(target, 'q2').click();
    await settle();
    const dialog = openDialog();
    typePhrase(dialog!, 'ext-q2');
    byTestId(dialog!, 'admin-questions-delete-confirm')!.click();
    await settle();
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.delete.questionDone{"question":"Question q2"}`
    );
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-total'));
  });

  it('keeps a refused question delete inside the dialog', async () => {
    const target = render({ counts: ALL_COUNTS });
    stubFetch({ type: 'failure', status: 403, data: { type: 'error' } });
    rowDelete(target, 'q3').click();
    await settle();
    const dialog = openDialog();
    typePhrase(dialog!, 'ext-q3');
    byTestId(dialog!, 'admin-questions-delete-confirm')!.click();
    await settle();
    expect(openDialog()).toBe(dialog);
    expect(dialog?.textContent).toContain(`${Q}.errors.writeFailed`);
    expect(mocks.refreshAll).not.toHaveBeenCalled();
  });

  it('Unpublish instead posts the question as a draft, closes the dialog and announces it', async () => {
    const target = render({ counts: ALL_COUNTS });
    const fetchMock = stubFetch({
      type: 'success',
      status: 200,
      data: { type: 'done', notice: 'unpublished', id: 'q3' }
    });
    reloadWith({
      counts: ALL_COUNTS,
      questions: [question('q1', 'ca'), READY_DRAFT, question('q3', 'cb', { draft: true })]
    });
    rowDelete(target, 'q3').click();
    await settle();
    const dialog = openDialog();
    byTestId(dialog!, 'admin-questions-delete-unpublish-instead')!.click();
    await settle();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: FormData }];
    expect(url).toBe('?/setQuestionDraft');
    expect(init.body.get('id')).toBe('q3');
    expect(init.body.get('draft')).toBe('true');
    expect(dialog?.open).toBe(false);
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.unpublish.questionDone{"question":"Question q3"}`
    );
  });

  it('reads a question with no count entry as having no answers and opens the delete dialog', async () => {
    const target = render({ counts: { q1: ALL_COUNTS.q1, q2: ALL_COUNTS.q2 } });
    rowDelete(target, 'q3').click();
    await settle();
    const dialog = openDialog();
    expect(dialog?.getAttribute('data-testid')).not.toBe('admin-questions-delete-counts-unknown');
    expect(dialog?.textContent).toContain(`${Q}.delete.questionAnswers{"total":0,"candidates":0,"parties":0}`);
    expect(byTestId(dialog!, 'admin-questions-delete-confirm')).not.toBeNull();
  });

  it('with unknown counts, opens a dialog that says why and offers only Unpublish instead and Close for a published question', async () => {
    const target = render({ counts: null });
    const fetchMock = stubFetch({});
    rowDelete(target, 'q3').click();
    await settle();
    const dialog = openDialog();
    expect(dialog?.getAttribute('data-testid')).toBe('admin-questions-delete-counts-unknown');
    expect(dialog?.textContent).toContain(`${Q}.delete.questionTitle{"question":"Question q3"}`);
    expect(dialog?.textContent).toContain(`${Q}.delete.questionCountsUnknown`);
    const names = buttonNames(dialog!);
    expect(names).toEqual([`${Q}.delete.unpublishInstead`, 'common.close', CLOSE_DIALOG]);
    for (const name of names) expect(name).not.toBe('');
    expect(names).not.toContain('common.cancel');
    expect([...dialog!.querySelectorAll('button')].slice(0, 2).map((button) => button.dataset.testid)).toEqual([
      'admin-questions-delete-unpublish-instead',
      'admin-questions-delete-counts-unknown-close'
    ]);
    expect(byTestId(dialog!, 'admin-questions-delete-confirm')).toBeNull();
    expect(dialog!.querySelector('input')).toBeNull();
    await expectNoAxeViolations(document.body);

    byTestId(dialog!, 'admin-questions-delete-counts-unknown-close')!.click();
    await settle();
    expect(dialog?.open).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('with unknown counts, offers only Close for a draft question', async () => {
    const target = render({ counts: null });
    rowDelete(target, 'q2').click();
    await settle();
    const dialog = openDialog();
    expect(dialog?.getAttribute('data-testid')).toBe('admin-questions-delete-counts-unknown');
    expect(dialog?.textContent).toContain(`${Q}.delete.alreadyDraft`);
    expect(buttonNames(dialog!)).toEqual(['common.close', CLOSE_DIALOG]);
    expect(dialog!.querySelector('input')).toBeNull();
  });

  it('explains why a category that still holds questions cannot be deleted, with one Close', async () => {
    const target = render({ counts: ALL_COUNTS });
    const fetchMock = stubFetch({});
    categoryDelete(target, 'cb').click();
    await settle();
    const dialog = openDialog();
    expect(dialog?.getAttribute('data-testid')).toBe('admin-questions-category-not-deletable');
    expect(dialog?.textContent).toContain(`${Q}.delete.categoryBlockedTitle{"category":"Category cb"}`);
    expect(dialog?.textContent).toContain(`${Q}.delete.categoryBlockedBody{"count":2}`);
    expect(buttonNames(dialog!)).toEqual(['common.close', CLOSE_DIALOG]);
    const close = byTestId(dialog!, 'admin-questions-category-not-deletable-close') as HTMLButtonElement;
    expect(close.textContent?.trim()).toBe('common.close');
    await expectNoAxeViolations(document.body);
    close.click();
    await settle();
    expect(dialog?.open).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks before deleting an empty category, deletes it and moves focus to the next heading', async () => {
    const categories = [category('ca', 1), category('cc', 2), category('cb', 3)];
    const target = render({ counts: ALL_COUNTS, categories });
    const fetchMock = stubFetch({
      type: 'success',
      status: 200,
      data: { type: 'done', notice: 'categoryDeleted', id: 'cc' }
    });
    reloadWith({ counts: ALL_COUNTS, categories: [category('ca', 1), category('cb', 3)] });
    categoryDelete(target, 'cc').click();
    await settle();
    const dialog = openDialog();
    expect(dialog?.textContent).toContain(`${Q}.delete.categoryTitle{"category":"Category cc"}`);
    expect(dialog?.textContent).toContain(`${Q}.delete.categoryBody`);
    const confirm = byTestId(dialog!, 'admin-questions-delete-category-confirm') as HTMLButtonElement;
    expect(confirm.textContent?.trim()).toBe(`${Q}.delete.categoryConfirm`);
    await expectNoAxeViolations(document.body);
    confirm.click();
    await settle();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: FormData }];
    expect(url).toBe('?/deleteCategory');
    expect(init.body.get('id')).toBe('cc');
    expect(dialog?.open).toBe(false);
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.delete.categoryDone{"category":"Category cc"}`
    );
    expect(document.activeElement).toBe(target.querySelector('[id="cb-heading"]'));
  });

  it('moves focus to Add category after deleting the last category', async () => {
    const target = render({ counts: ALL_COUNTS, categories: [...CATEGORIES, category('cc', 3)] });
    stubFetch({ type: 'success', status: 200, data: { type: 'done', notice: 'categoryDeleted', id: 'cc' } });
    reloadWith({ counts: ALL_COUNTS });
    categoryDelete(target, 'cc').click();
    await settle();
    byTestId(openDialog()!, 'admin-questions-delete-category-confirm')!.click();
    await settle();
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-add-category'));
  });

  it('closes the dialog and explains in the alert banner when the category gained a question meanwhile', async () => {
    const target = render({ counts: ALL_COUNTS, categories: [...CATEGORIES, category('cc', 3)] });
    stubFetch({ type: 'failure', status: 422, data: { type: 'refused', reason: 'inUse' } });
    reloadWith({
      counts: ALL_COUNTS,
      categories: [...CATEGORIES, category('cc', 3)],
      questions: [...QUESTIONS, question('q9', 'cc')]
    });
    categoryDelete(target, 'cc').click();
    await settle();
    const dialog = openDialog();
    byTestId(dialog!, 'admin-questions-delete-category-confirm')!.click();
    await settle();
    expect(dialog?.open).toBe(false);
    const alert = byTestId(target, 'admin-questions-refused');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent?.trim()).toBe(`${Q}.delete.categoryBlockedBody{"count":1}`);
  });
});

/** A Move button of reorder mode, by its zone (`categories` or a category id), position and direction. */
function moveButtonOf(root: ParentNode, zone: string, index: number, direction: 'up' | 'down'): HTMLButtonElement {
  const button = root.querySelector<HTMLButtonElement>(
    `button[data-zone="${zone}"][data-index="${index}"][data-move="${direction}"]`
  );
  if (!button) throw new Error(`no move ${direction} at ${zone}/${index}`);
  return button;
}

/** The ids of the questions a section's rows show, in order. */
function rowIds(root: ParentNode, categoryId: string): Array<string | undefined> {
  return [
    ...root.querySelectorAll<HTMLElement>(
      `[data-category-id="${categoryId}"] [data-testid="admin-questions-row"] [id$="-name"]`
    )
  ].map((name) => name.id.replace(/-name$/, ''));
}

/** Press Reorder questions and let the page settle. */
async function enterReorder(root: ParentNode): Promise<void> {
  byTestId(root, 'admin-questions-reorder')!.click();
  await settle();
}

/** Let the announcer write its waiting announcement. */
function announced(root: ParentNode): string | undefined {
  vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
  flushSync();
  return byTestId(root, 'admin-questions-reorder-announcer')?.textContent?.trim();
}

/** Stub an element's box. */
function stubBox(element: Element, y: number, height: number): void {
  element.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y, width: 400, height });
}

function pointer(type: string, target: EventTarget, y: number): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: 10,
      clientY: y,
      bubbles: true
    })
  );
}

/** Drag `handle` from `fromY` and release at `toY`, through the window as the sortable hears it, letting the page update after each event as a browser does. */
function drag(handle: Element, fromY: number, toY: number): void {
  pointer('pointerdown', handle, fromY);
  flushSync();
  pointer('pointermove', window, fromY + 10);
  flushSync();
  pointer('pointermove', window, toY);
  flushSync();
  pointer('pointerup', window, toY);
  flushSync();
}

/** The stored order after `cb` has been moved first, as a reload after the save would read it. */
const REORDERED = { categories: [category('cb', 1), category('ca', 2, { category_type: 'info' })] };

/** Hold the announcer's delay, so a test can let it pass with {@link announced}. */
function holdAnnouncements(): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
}

describe('reordering on the questions list page', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('offers Reorder questions, absent with no category and disabled with its reason while a filter is set', () => {
    const plain = render();
    const reorder = byTestId(plain, 'admin-questions-reorder')!;
    expect(reorder.textContent?.trim()).toBe(`${Q}.actions.reorder`);
    expect(reorder.getAttribute('aria-disabled')).toBeNull();
    expect(byTestId(render({ categories: [], questions: [] }), 'admin-questions-reorder')).toBeNull();

    const filtered = render({ query: { status: 'draft' } });
    const disabled = byTestId(filtered, 'admin-questions-reorder')!;
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
    const reasonId = disabled.getAttribute('aria-describedby')?.split(' ')[0];
    expect(document.getElementById(reasonId!)?.textContent?.trim()).toBe(`${Q}.reorder.filtersActive`);
    disabled.click();
    flushSync();
    expect(byTestId(filtered, 'admin-questions-reorder-save')).toBeNull();
  });

  it('enters reorder mode without the filters, the total line, Add category or any action, with the instructions, Save order unchanged and focus on the first Move down', async () => {
    const target = render();
    await enterReorder(target);
    for (const gone of [
      'admin-questions-filters',
      'admin-questions-total',
      'admin-questions-add-category',
      'admin-questions-reorder',
      'admin-questions-row-visibility',
      'admin-questions-row-delete',
      'admin-questions-category-edit',
      'admin-questions-category-add-question',
      'admin-questions-row-edit'
    ])
      expect(byTestId(target, gone)).toBeNull();
    expect(byTestId(target, 'admin-questions-row')?.querySelector('[id$="-name"]')?.textContent?.trim()).toBe(
      'Question q1'
    );
    expect(byTestId(target, 'admin-questions-reorder-instructions')?.textContent?.trim()).toBe(
      `${Q}.reorder.instructions`
    );
    const save = byTestId(target, 'admin-questions-reorder-save')!;
    expect(save.textContent?.trim()).toBe(`${Q}.reorder.save`);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    const reasonId = save.getAttribute('aria-describedby')?.split(' ')[0];
    expect(document.getElementById(reasonId!)?.textContent?.trim()).toBe(`${Q}.reorder.unchanged`);
    expect(byTestId(target, 'admin-questions-reorder-discard')?.textContent?.trim()).toBe(`${Q}.reorder.discard`);
    expect(document.activeElement).toBe(moveButtonOf(target, 'categories', 0, 'down'));
    expect(byTestId(target, 'admin-questions-reorder-announcer')?.getAttribute('aria-live')).toBe('assertive');
    await expectNoAxeViolations(target);
  });

  it('moves a category and a question at once, announces each move and keeps focus on the moved item', async () => {
    holdAnnouncements();
    const target = render();
    await enterReorder(target);
    const up = moveButtonOf(target, 'categories', 1, 'up');
    up.focus();
    up.click();
    await settle();
    expect(sectionIds(target)).toEqual(['cb', 'ca']);
    expect(announced(target)).toBe(`${Q}.reorder.movedCategory{"category":"Category cb","position":1,"count":2}`);
    expect(document.activeElement).toBe(moveButtonOf(target, 'categories', 0, 'down'));

    const down = moveButtonOf(target, 'cb', 0, 'down');
    down.focus();
    down.click();
    await settle();
    expect(rowIds(target, 'cb')).toEqual(['q3', 'q2']);
    expect(target.querySelector('[data-category-id="cb"] [data-testid="admin-questions-row"]')?.textContent).toContain(
      'Question q3'
    );
    expect(announced(target)).toBe(
      `${Q}.reorder.movedQuestion{"question":"Question q2","position":2,"count":2,"category":"Category cb"}`
    );
    expect(document.activeElement).toBe(moveButtonOf(target, 'cb', 1, 'up'));
    expect(byTestId(target, 'admin-questions-reorder-save')?.getAttribute('aria-disabled')).toBeNull();
  });

  it('announces a dropped question as a keyboard move and focuses its Move down when it lands first', async () => {
    holdAnnouncements();
    const target = render();
    await enterReorder(target);
    const section = target.querySelector('[data-category-id="cb"]')!;
    const zone = section.querySelector('[data-reorder-zone]')!;
    stubBox(zone, 0, 80);
    const rows = [...section.querySelectorAll('[data-testid="admin-questions-row"]')];
    rows.forEach((row, index) => stubBox(row, index * 40, 32));
    const handle = rows[1].querySelector('[data-testid="admin-questions-drag-handle"]')!;
    drag(handle, 50, 5);
    await settle();
    expect(rowIds(target, 'cb')).toEqual(['q3', 'q2']);
    expect(announced(target)).toBe(
      `${Q}.reorder.movedQuestion{"question":"Question q3","position":1,"count":2,"category":"Category cb"}`
    );
    expect(document.activeElement).toBe(moveButtonOf(target, 'cb', 0, 'down'));
  });

  it('announces a dropped category as a keyboard move and focuses its Move up', async () => {
    holdAnnouncements();
    const target = render();
    await enterReorder(target);
    const sections = [...target.querySelectorAll('[data-testid="admin-questions-category"]')];
    const zone = sections[0].parentElement!;
    expect(zone.hasAttribute('data-reorder-zone')).toBe(true);
    stubBox(zone, 0, 200);
    sections.forEach((section, index) => stubBox(section, index * 100, 80));
    const handle = sections[0].querySelector('[data-testid="admin-questions-drag-handle"]')!;
    drag(handle, 40, 190);
    await settle();
    expect(sectionIds(target)).toEqual(['cb', 'ca']);
    expect(announced(target)).toBe(`${Q}.reorder.movedCategory{"category":"Category ca","position":2,"count":2}`);
    expect(document.activeElement).toBe(moveButtonOf(target, 'categories', 1, 'up'));
  });

  it('saves the whole order in one request, then ends reorder mode, says so and focuses Reorder questions', async () => {
    const target = render();
    await enterReorder(target);
    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    const fetchMock = stubFetch({ type: 'success', status: 200, data: { type: 'reordered' } });
    reloadWith(REORDERED);
    byTestId(target, 'admin-questions-reorder-save')!.click();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: FormData }];
    expect(url).toBe('?/reorder');
    expect(JSON.parse(String(init.body.get('order')))).toEqual([
      { category_id: 'cb', question_ids: ['q2', 'q3'] },
      { category_id: 'ca', question_ids: ['q1'] }
    ]);
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(byTestId(target, 'admin-questions-reorder-save')).toBeNull();
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(`${Q}.reorder.saved`);
    expect(sectionIds(target)).toEqual(['cb', 'ca']);
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-reorder'));
  });

  it('holds every control while the save is pending', async () => {
    const target = render();
    await enterReorder(target);
    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    const pending: Array<(response: { text: () => Promise<string> }) => void> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise((resolve) => pending.push(resolve)))
    );
    byTestId(target, 'admin-questions-reorder-save')!.click();
    await settle();
    expect(byTestId(target, 'admin-questions-reorder-save')?.hasAttribute('disabled')).toBe(true);
    expect(byTestId(target, 'admin-questions-reorder-discard')?.hasAttribute('disabled')).toBe(true);
    for (const button of target.querySelectorAll<HTMLButtonElement>('button[data-move]'))
      expect(button.disabled).toBe(true);
    expect(pending).toHaveLength(1);
    const text = JSON.stringify({ type: 'failure', status: 500, data: { type: 'failed' } });
    pending[0]({ text: async () => text });
    await settle();
    expect(moveButtonOf(target, 'categories', 1, 'up').disabled).toBe(false);
  });

  it.each([
    ['a failed save', JSON.stringify({ type: 'failure', status: 500, data: { type: 'failed' } })],
    ['an answer that cannot be read', '']
  ])('keeps reorder mode and the arrangement after %s, in an alert, with focus on Save order', async (_label, text) => {
    const target = render();
    await enterReorder(target);
    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ text: async () => text }))
    );
    byTestId(target, 'admin-questions-reorder-save')!.click();
    await settle();
    const alert = byTestId(target, 'admin-questions-refused');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent?.trim()).toBe(`${Q}.reorder.failed`);
    expect(byTestId(target, 'admin-questions-reorder-reload')).toBeNull();
    expect(sectionIds(target)).toEqual(['cb', 'ca']);
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-reorder-save'));
  });

  it('refuses a stale save with Reload questions, which reloads, ends reorder mode and focuses Reorder questions', async () => {
    const target = render();
    await enterReorder(target);
    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    stubFetch({ type: 'failure', status: 409, data: { type: 'stale' } });
    byTestId(target, 'admin-questions-reorder-save')!.click();
    await settle();
    const alert = byTestId(target, 'admin-questions-refused');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent).toContain(`${Q}.reorder.stale`);
    const reload = byTestId(target, 'admin-questions-reorder-reload')!;
    expect(reload.textContent?.trim()).toBe(`${Q}.reorder.reload`);
    expect(sectionIds(target)).toEqual(['cb', 'ca']);

    reloadWith({ questions: [...QUESTIONS, question('q4', 'ca', { sort_order: 2 })] });
    reload.click();
    await settle();
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(byTestId(target, 'admin-questions-reorder-save')).toBeNull();
    expect(rowIds(target, 'ca')).toEqual(['q1', 'q4']);
    expect(sectionIds(target)).toEqual(['ca', 'cb']);
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-reorder'));
  });

  it("puts reorder mode's save row after the list, below the instructions: Discard new order before Save order", async () => {
    const target = render();
    await enterReorder(target);
    const save = byTestId(target, 'admin-questions-reorder-save')!;
    const discard = byTestId(target, 'admin-questions-reorder-discard')!;
    const saveRow = save.closest<HTMLElement>('[role="group"][aria-label="adminApp.components.formActions.label"]')!;
    expect(saveRow).not.toBeNull();
    expect(saveRow.contains(discard)).toBe(true);
    expect(discard.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const lastSection = [...target.querySelectorAll('[data-reorder-item]')].at(-1)!;
    expect(lastSection.compareDocumentPosition(saveRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      byTestId(target, 'admin-questions-reorder-instructions')!.compareDocumentPosition(lastSection) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('shows a stale refusal with Reload questions in the save row above Save order; Dismiss message hides it and focuses Save order', async () => {
    const target = render();
    await enterReorder(target);
    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    stubFetch({ type: 'failure', status: 409, data: { type: 'stale' } });
    byTestId(target, 'admin-questions-reorder-save')!.click();
    await settle();
    const save = byTestId(target, 'admin-questions-reorder-save')!;
    const saveRow = save.closest<HTMLElement>('[role="group"][aria-label="adminApp.components.formActions.label"]')!;
    const alert = byTestId(target, 'admin-questions-refused')!;
    expect(saveRow.contains(alert)).toBe(true);
    expect(saveRow.contains(byTestId(target, 'admin-questions-reorder-reload'))).toBe(true);
    expect(alert.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(target.querySelectorAll('[data-testid="admin-questions-refused"]')).toHaveLength(1);
    byTestId(target, 'admin-questions-refused-dismiss')!.click();
    await settle();
    expect(alert.textContent?.trim()).toBe('');
    expect(document.activeElement).toBe(save);
    expect(sectionIds(target)).toEqual(['cb', 'ca']);
  });

  it('discards the new order without a dialog and focuses Reorder questions', async () => {
    const target = render();
    await enterReorder(target);
    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    const fetchMock = stubFetch({});
    byTestId(target, 'admin-questions-reorder-discard')!.click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(byTestId(target, 'admin-questions-reorder-save')).toBeNull();
    expect(sectionIds(target)).toEqual(['ca', 'cb']);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-reorder'));
    await enterReorder(target);
    expect(byTestId(target, 'admin-questions-reorder-save')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('holds a navigation away from a changed order in a danger dialog; Cancel keeps the arrangement and focuses Save order, and confirming leaves', async () => {
    const target = render();
    await enterReorder(target);
    const cancelled = vi.fn();
    const away = new URL('/admin/jobs', window.location.href);
    expect(mocks.navigationGuards).toHaveLength(1);
    const guard = mocks.navigationGuards[0];

    guard({ type: 'link', to: { url: away }, cancel: cancelled });
    expect(cancelled).not.toHaveBeenCalled();

    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    guard({ type: 'link', to: { url: away }, cancel: cancelled });
    await settle();
    expect(cancelled).toHaveBeenCalledTimes(1);
    let dialog = openDialog()!;
    expect(dialog.textContent).toContain(`${Q}.reorder.leaveTitle`);
    expect(dialog.textContent).toContain(`${Q}.reorder.leaveBody`);
    const cancel = [...dialog.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'common.cancel'
    )!;
    cancel.click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(sectionIds(target)).toEqual(['cb', 'ca']);
    expect(document.activeElement).toBe(byTestId(target, 'admin-questions-reorder-save'));
    expect(mocks.goto).not.toHaveBeenCalled();

    guard({ type: 'link', to: { url: away }, cancel: cancelled });
    await settle();
    dialog = openDialog()!;
    const confirm = byTestId(dialog, 'admin-questions-reorder-leave-confirm')!;
    expect(confirm.textContent?.trim()).toBe(`${Q}.reorder.leaveConfirm`);
    confirm.click();
    await settle();
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    expect(String(mocks.goto.mock.calls[0][0])).toBe(away.href);
    const after = vi.fn();
    guard({ type: 'link', to: { url: away }, cancel: after });
    expect(after).not.toHaveBeenCalled();
  });

  it('asks the browser before an unload only while the order is changed', async () => {
    const target = render();
    await enterReorder(target);
    function unload(): boolean {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }
    expect(unload()).toBe(false);
    moveButtonOf(target, 'categories', 1, 'up').click();
    await settle();
    expect(unload()).toBe(true);
    byTestId(target, 'admin-questions-reorder-discard')!.click();
    await settle();
    expect(unload()).toBe(false);
  });
});

/** Answer each posted action with its reply, by the action named in the address. */
function stubActions(replies: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) => ({
    text: async () => JSON.stringify(replies[url.replace(/^.*\?\//, '')] ?? null)
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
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

const UPLOAD_PATH = 'M10 16h4';

describe('importing and exporting on the questions list page', () => {
  it('puts Import and Export after Add category and before Reorder questions, as normal buttons with their icons', async () => {
    const target = render();
    const ids = [...target.querySelectorAll<HTMLElement>('[data-testid^="admin-questions-"]')]
      .map((element) => element.dataset.testid)
      .filter((id) =>
        [
          'admin-questions-add-category',
          'admin-questions-import',
          'admin-questions-export',
          'admin-questions-reorder'
        ].includes(id!)
      );
    expect(ids).toEqual([
      'admin-questions-add-category',
      'admin-questions-import',
      'admin-questions-export',
      'admin-questions-reorder'
    ]);
    const importButton = byTestId(target, 'admin-questions-import') as HTMLButtonElement;
    const exportButton = byTestId(target, 'admin-questions-export') as HTMLButtonElement;
    expect(importButton.textContent?.trim()).toBe('adminApp.import.actions.import');
    expect(exportButton.textContent?.trim()).toBe('adminApp.import.actions.export');
    for (const button of [importButton, exportButton]) {
      expect(button.tagName).toBe('BUTTON');
      expect(button.className).toContain('btn-ghost');
      expect(button.className).not.toContain('btn-primary');
      expect(button.getAttribute('aria-disabled')).toBeNull();
    }
    await vi.waitFor(() => expect(importButton.querySelector('svg')?.innerHTML).toContain(UPLOAD_PATH));
    await vi.waitFor(() => expect(exportButton.querySelector('svg')?.innerHTML).not.toBe(''));
    expect(exportButton.querySelector('svg')?.innerHTML).not.toContain(UPLOAD_PATH);
    await expectNoAxeViolations(target);
  });

  it('keeps Import enabled and disables Export with its reason while the project has no category', async () => {
    const target = render({ categories: [], questions: [] });
    const importButton = byTestId(target, 'admin-questions-import') as HTMLButtonElement;
    expect(importButton.getAttribute('aria-disabled')).toBeNull();
    const exportButton = byTestId(target, 'admin-questions-export') as HTMLButtonElement;
    expect(exportButton.getAttribute('aria-disabled')).toBe('true');
    const reasonId = exportButton.getAttribute('aria-describedby')?.split(' ')[0];
    const reason = document.getElementById(reasonId!);
    expect(reason?.textContent?.trim()).toBe('adminApp.import.export.nothing');
    expect(reason?.className).toContain('small-info');
    const fetchMock = stubActions({});
    exportButton.click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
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
    const fetchMock = stubActions({ exportRows: exportedReply(0) });
    const exportButton = byTestId(target, 'admin-questions-export') as HTMLButtonElement;
    exportButton.focus();
    exportButton.click();
    await settle();
    const dialog = byTestId(document, 'admin-export-dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['?/exportRows']);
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
    const fetchMock = stubActions({
      checkImport: checkedReply(fixture),
      commitImport: importedReply({ created: 2, updated: 1 })
    });
    byTestId(target, 'admin-questions-import')!.click();
    await settle();
    const dialog = byTestId(document, 'admin-import-dialog') as HTMLDialogElement;
    const input = byTestId(dialog, 'admin-import-file') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [jsonFile(editedDocument(fixture.exported, renameFirst))],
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
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['?/checkImport', '?/commitImport']);
    expect(dialog.open).toBe(true);
    expect(byTestId(dialog, 'admin-import-result')).not.toBeNull();
  });

  it('says in the page banner which file was exported, with the images it left out', async () => {
    const target = render();
    stubActions({ exportRows: exportedReply(2) });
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
