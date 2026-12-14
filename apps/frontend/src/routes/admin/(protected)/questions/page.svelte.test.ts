/**
 * The questions list page, mounted for real against fake contexts: Add category as the one main action and in the empty state, Edit category per header, the created banner; the categories in stored order with the total line, the filters shown by what the project holds and the constituency options narrowed by the chosen election, the filtered total and Clear filters, a submit navigating to the serialized filters, and the empty, no-result, load-failure and counts-failure states, each without an axe violation.
 *
 * Deleting: one Delete per row and one Delete category per header, each always enabled and described by its name; the delete-question dialog naming the answer counts, asking for the external id and offering Unpublish instead; with unknown counts a dialog that can only unpublish or close; a category that still holds questions explained in a dialog with one Close; an empty category deleted through its dialog; focus placed on the category or next heading, or the total line after a question delete and Add category after the last category's; a `notEmpty` refusal in the alert banner; axe clean with each dialog open.
 *
 * Publishing: one toggle per question row and per category header whose label and icon follow the state; a draft that is not ready keeps a focusable, disabled Publish described by its readiness line; a question's outcome announced after the list reloads with focus kept on the toggle, or moved to the category heading when a filter takes the question out of the list; refusals in an alert banner; the category dialogs stating their consequence, posting the change, and keeping a refusal inside the dialog; axe clean with the toggles and with each dialog open.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { EMPTY_QUESTION_LIST_QUERY } from '#lib/admin/questions/listQuery.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { QuestionListQuery } from '#lib/admin/questions/listQuery.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
  getRoute: {
    current: (options: string | { route: string; categoryId?: string }) =>
      typeof options === 'string' ? `/route/${options}` : `/route/${options.route}/${options.categoryId}`
  },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  goto: vi.fn(),
  url: new URL('http://localhost/admin/questions'),
  invalidateAll: vi.fn(async () => undefined),
  /** The enhance callback of each enhanced form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('$app/navigation', () => ({ goto: mocks.goto, invalidateAll: mocks.invalidateAll }));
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
  created?: { id: string; name: string } | null;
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
  mocks.invalidateAll.mockClear();
  mocks.enhanced.length = 0;
  mocks.url = new URL('http://localhost/admin/questions');
  vi.unstubAllGlobals();
});

/** The page's data for an input. */
function dataOf(input: PageInput = {}) {
  return {
    query: { ...EMPTY_QUESTION_LIST_QUERY, ...input.query },
    categories: input.categories ?? CATEGORIES,
    questions: input.questions ?? QUESTIONS,
    counts: input.counts === undefined ? { q1: { candidates: 1, organizations: 2 } } : input.counts,
    elections: input.elections ?? [{ id: EL_1, name: 'Election one', constituencyIds: [CO_1] }],
    constituencies: input.constituencies ?? [],
    created: input.created ?? null,
    error: input.error ?? false
  };
}

/** The page's props, reactive, so a test can replace the data as a reload would. */
let props: { data: ReturnType<typeof dataOf> } = { data: dataOf() };

function render(input: PageInput = {}): HTMLElement {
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

  it('renders no action whose page or write does not exist yet', () => {
    const target = render();
    expect(byTestId(target, 'admin-questions-reorder')).toBeNull();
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

  it('gives each category header Edit category, described by its heading, before its publish toggle', async () => {
    const target = render();
    const section = target.querySelector<HTMLElement>('[data-category-id="cb"]')!;
    const edit = byTestId(section, 'admin-questions-category-edit') as HTMLAnchorElement;
    expect(edit.tagName).toBe('A');
    expect(edit.getAttribute('href')).toBe('/route/AdminAppQuestionCategory/cb');
    expect(edit.textContent?.trim()).toBe(`${Q}.category.edit`);
    expect(edit.getAttribute('aria-describedby')).toBe('cb-heading');
    const toggle = byTestId(section, 'admin-questions-category-visibility')!;
    expect(edit.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(target.querySelectorAll('[data-testid="admin-questions-category-edit"]').length).toBe(2);
    await expectNoAxeViolations(target);
  });

  it('announces a category a create has just named', async () => {
    const target = render({ created: { id: 'ca', name: 'Category ca' } });
    await tick();
    flushSync();
    expect(byTestId(target, 'admin-questions-status')?.textContent?.trim()).toBe(
      `${Q}.category.created{"category":"Category ca"}`
    );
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
      expect(select.options[0].textContent?.trim()).toBe(`${Q}.filters.any`);
    }
    expect(byTestId(target, 'admin-questions-filters-apply')?.textContent?.trim()).toBe(`${Q}.filters.apply`);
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
    mocks.url = new URL('http://localhost/admin/questions?status=draft&categoryType=opinion');
    const filtered = render({ query: { status: 'draft', categoryType: 'opinion' } });
    expect(rowToggle(filtered, 'q2').closest('form')?.getAttribute('action')).toBe(
      '?status=draft&categoryType=opinion&/setQuestionDraft'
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
    expect(mocks.invalidateAll).not.toHaveBeenCalled();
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
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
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
    expect(mocks.invalidateAll).not.toHaveBeenCalled();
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

/** Replace the page's data on the next reload, as `invalidateAll` would. */
function reloadWith(next: PageInput): void {
  mocks.invalidateAll.mockImplementationOnce(async () => {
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
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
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
    expect(mocks.invalidateAll).not.toHaveBeenCalled();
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
    stubFetch({ type: 'failure', status: 422, data: { type: 'refused', reason: 'notEmpty' } });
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
