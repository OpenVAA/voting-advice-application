/**
 * The questions list page, mounted for real against fake contexts: the categories in stored order with the total line, the filters shown by what the project holds and the constituency options narrowed by the chosen election, the filtered total and Clear filters, a submit navigating to the serialized filters, and the empty, no-result, load-failure and counts-failure states, each without an axe violation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_QUESTION_LIST_QUERY } from '#lib/admin/questions/listQuery.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { QuestionListQuery } from '#lib/admin/questions/listQuery.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
  getRoute: { current: () => '/admin/questions' },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({ goto: vi.fn() }));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('$app/navigation', () => ({ goto: mocks.goto, invalidateAll: vi.fn() }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/questions') } }));
vi.mock('$app/forms', () => ({ applyAction: vi.fn(), enhance: () => ({ destroy: () => undefined }) }));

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
}

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.goto.mockClear();
});

function render(input: PageInput = {}): HTMLElement {
  const data = {
    query: { ...EMPTY_QUESTION_LIST_QUERY, ...input.query },
    categories: input.categories ?? CATEGORIES,
    questions: input.questions ?? QUESTIONS,
    counts: input.counts === undefined ? { q1: { candidates: 1, organizations: 2 } } : input.counts,
    elections: input.elections ?? [{ id: EL_1, name: 'Election one', constituencyIds: [CO_1] }],
    constituencies: input.constituencies ?? [],
    error: input.error ?? false
  };
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: { data } as never });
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
    for (const id of [
      'admin-questions-add-category',
      'admin-questions-reorder',
      'admin-questions-category-edit',
      'admin-questions-category-visibility',
      'admin-questions-category-delete',
      'admin-questions-row-visibility',
      'admin-questions-row-delete'
    ])
      expect(byTestId(target, id)).toBeNull();
    expect(target.querySelectorAll('[data-testid="admin-questions-table"] button').length).toBe(0);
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

  it('says the project has no categories yet', async () => {
    const target = render({ categories: [], questions: [] });
    expect(byTestId(target, 'admin-questions-empty')?.textContent).toContain(`${Q}.list.empty`);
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
