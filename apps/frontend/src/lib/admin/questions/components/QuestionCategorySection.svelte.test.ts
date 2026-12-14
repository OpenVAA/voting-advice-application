/**
 * `QuestionCategorySection.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the header band with its focusable heading and meta line, the question table with its caption, region, positions, names, external ids, types, answer counts and statuses, the counts' unavailable state, an empty category, a draft category that is not ready, the Actions column only with row actions, the name's fallbacks, and no axe violation.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { QuestionCategorySectionProps } from './QuestionCategorySection.type';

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

const { QuestionCategorySection } = await import('./index');

const ALL_NAMES = { en: 'X', fi: 'X', sv: 'X' };

function category(overrides: Partial<AdminQuestionCategoryRow> = {}): AdminQuestionCategoryRow {
  return {
    id: 'c1',
    external_id: 'cat-1',
    name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: false,
    updated_at: '2026-12-14T10:00:00.123456+00:00',
    category_type: 'opinion',
    ...overrides
  };
}

function question(id: string, overrides: Partial<AdminQuestionRow> = {}): AdminQuestionRow {
  return {
    id,
    external_id: `ext-${id}`,
    name: { en: `Question ${id}`, fi: `Kysymys ${id}`, sv: `Fråga ${id}` },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: false,
    updated_at: '2026-12-14T10:00:00.123456+00:00',
    category_id: 'c1',
    type: 'boolean',
    choices: null,
    ...overrides
  };
}

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Partial<QuestionCategorySectionProps> & { questions?: Array<AdminQuestionRow> } = {}) {
  const { questions = [question('q1'), question('q2', { sort_order: 2 })], ...rest } = props;
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(QuestionCategorySection, {
    target,
    props: {
      section: { category: category(), questions, questionCount: questions.length },
      counts: { q1: { candidates: 12, organizations: 3 }, q2: { candidates: 0, organizations: 0 } },
      ...rest
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const Q = 'adminApp.questions';

function rows(target: HTMLElement): Array<HTMLTableRowElement> {
  return [...target.querySelectorAll<HTMLTableRowElement>('[data-testid="admin-questions-row"]')];
}

function headers(target: HTMLElement): Array<string> {
  return [...target.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '');
}

describe('QuestionCategorySection', () => {
  it('renders a published category with its heading, meta line, caption and region', async () => {
    const target = render();
    const section = target.querySelector<HTMLElement>('[data-testid="admin-questions-category"]')!;
    expect(section.tagName).toBe('SECTION');
    expect(section.dataset.categoryId).toBe('c1');
    expect(section.getAttribute('aria-labelledby')).toBe('c1-heading');
    const heading = section.querySelector('h2')!;
    expect(heading.id).toBe('c1-heading');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.textContent?.trim()).toBe('Talous');
    expect(section.textContent).toContain(
      `${Q}.category.meta{"count":2,"type":"${Q}.categoryTypes.opinion","status":"${Q}.status.visible"}`
    );
    expect(section.querySelector('caption')?.textContent?.trim()).toBe('Talous');
    expect(section.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe(
      `${Q}.table.regionLabel{"category":"Talous"}`
    );
    expect(section.querySelector('[data-testid="admin-questions-table"]')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('renders the rows in the section order with position, name, external id, type, counts and status', () => {
    const target = render();
    const [first, second] = rows(target);
    expect(rows(target).length).toBe(2);
    expect(first.querySelector('td')?.textContent?.trim()).toBe('1');
    expect(second.querySelector('td')?.textContent?.trim()).toBe('2');
    const rowHeader = first.querySelector('th[scope="row"]')!;
    expect(rowHeader.querySelector('#q1-name')?.textContent?.trim()).toBe('Kysymys q1');
    expect(rowHeader.textContent).toContain('ext-q1');
    const cells = [...first.querySelectorAll('td')].map((td) => td.textContent?.trim());
    expect(cells).toEqual(['1', `${Q}.types.boolean`, '12', '3', `${Q}.status.visible`]);
    const countCell = first.querySelectorAll('td')[2];
    expect(countCell.className).toContain('tabular-nums');
    expect(countCell.className).toContain('text-right');
    expect(headers(target)).toEqual([
      `${Q}.columns.position`,
      `${Q}.columns.question`,
      `${Q}.columns.type`,
      `${Q}.columns.candidateAnswers`,
      `${Q}.columns.partyAnswers`,
      `${Q}.columns.status`
    ]);
  });

  it('says a question has no external id', () => {
    const target = render({ questions: [question('q1', { external_id: null })] });
    expect(rows(target)[0].querySelector('th')?.textContent).toContain(`${Q}.question.noExternalId`);
  });

  it('shows the counts as not available when they could not be read or a question has none', () => {
    for (const counts of [null, {}]) {
      const target = render({ counts, questions: [question('q1')] });
      const countCells = [...rows(target)[0].querySelectorAll('td')].slice(2, 4);
      for (const cell of countCells) {
        expect(cell.querySelector('[aria-hidden="true"]')?.textContent).toBe('—');
        expect(cell.querySelector('.sr-only')?.textContent).toBe(`${Q}.answers.unavailable`);
      }
    }
  });

  it('falls back to the default locale and then to the untitled text for a name', () => {
    const target = render({
      questions: [question('q1', { name: { en: 'Only English' } }), question('q2', { name: null, sort_order: 2 })]
    });
    expect(target.querySelector('#q1-name')?.textContent?.trim()).toBe('Only English');
    expect(target.querySelector('#q2-name')?.textContent?.trim()).toBe(`${Q}.question.untitled`);
  });

  it('shows the readiness line of a draft question that is not ready', () => {
    const target = render({ questions: [question('q1', { draft: true, name: { en: 'Draft' } })] });
    expect(target.querySelector('#q1-readiness')?.textContent).toContain(`${Q}.readiness.notReady`);
  });

  it('renders an empty category with its empty state and no table', async () => {
    const target = render({ questions: [] });
    expect(target.querySelector('table')).toBeNull();
    expect(target.textContent).toContain(`${Q}.category.empty`);
    expect(target.textContent).toContain(`${Q}.category.meta{"count":0`);
    await expectNoAxeViolations(target);
  });

  it('renders a draft category that is not ready with its readiness line', async () => {
    const target = render({
      section: {
        category: category({ draft: true, name: { en: 'Economy' } }),
        questions: [question('q1', { name: ALL_NAMES })],
        questionCount: 1
      }
    });
    const section = target.querySelector('[data-testid="admin-questions-category"]')!;
    expect(section.textContent).toContain(`"status":"${Q}.status.draft"`);
    const line = target.querySelector<HTMLElement>('#c1-readiness');
    expect(line?.textContent).toContain(`${Q}.readiness.notReady`);
    expect(line?.textContent).toContain(`${Q}.readiness.nameMissing`);
    expect(target.querySelector('#q1-readiness')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('names the not-ready questions of a draft category even when the filters leave them out', () => {
    const unready = question('q9', { name: { en: 'Hidden one' } });
    const target = render({
      section: { category: category({ draft: true, name: ALL_NAMES }), questions: [], questionCount: 1 },
      categoryQuestions: [unready]
    });
    expect(target.querySelector('#c1-readiness')?.textContent).toContain(
      `${Q}.readiness.questionsNotReady{\\"questions\\":\\"Hidden one\\"}`
    );
  });

  it('has no Actions column without row actions, and one with them', () => {
    expect(headers(render())).not.toContain(`${Q}.columns.actions`);
    const rowActions = createRawSnippet((row: () => AdminQuestionRow) => ({
      render: () => `<span data-testid="row-action">${row().id}</span>`
    }));
    const target = render({ rowActions });
    expect(headers(target)).toContain(`${Q}.columns.actions`);
    expect([...target.querySelectorAll('[data-testid="row-action"]')].map((el) => el.textContent)).toEqual([
      'q1',
      'q2'
    ]);
  });

  it('renders the header actions and a custom name cell when given', () => {
    const headerActions = createRawSnippet((row: () => AdminQuestionCategoryRow) => ({
      render: () => `<span data-testid="header-action">${row().id}</span>`
    }));
    const nameCell = createRawSnippet((row: () => AdminQuestionRow) => ({
      render: () => `<span data-testid="name-cell">${row().id}</span>`
    }));
    const target = render({ headerActions, nameCell });
    expect(target.querySelector('[data-testid="header-action"]')?.textContent).toBe('c1');
    expect([...target.querySelectorAll('[data-testid="name-cell"]')].map((el) => el.textContent)).toEqual(['q1', 'q2']);
  });

  it('gives actions the ids that describe them: the heading for a category action, the name for a row action', async () => {
    const headerActions = createRawSnippet((row: () => AdminQuestionCategoryRow) => ({
      render: () => `<a href="#edit" aria-describedby="${row().id}-heading" data-testid="header-action">Edit</a>`
    }));
    const rowActions = createRawSnippet((row: () => AdminQuestionRow) => ({
      render: () => `<a href="#publish" aria-describedby="${row().id}-name" data-testid="row-action">Publish</a>`
    }));
    const target = render({ headerActions, rowActions });
    function describedText(element: Element): string | undefined {
      return document.getElementById(element.getAttribute('aria-describedby') ?? '')?.textContent?.trim();
    }
    expect(describedText(target.querySelector('[data-testid="header-action"]')!)).toBe(
      target.querySelector('h2')?.textContent?.trim()
    );
    expect([...target.querySelectorAll('[data-testid="row-action"]')].map(describedText)).toEqual([
      'Kysymys q1',
      'Kysymys q2'
    ]);
    await expectNoAxeViolations(target);
  });
});
