/**
 * `EntityComparison` over a data root: the entities' basic information in columns, above their answers to the opinion questions. A message is its key.
 */

import { dynamicSettings } from '@openvaa/app-shared';
import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { Match, SubMatch } from '@openvaa/matching';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import { QUESTION_ORDER } from '#lib/utils/questions/index.ts';
import type { EntityComparisonProps } from './EntityComparison.type';

const context = {
  locale: 'en',
  locales: ['en'],
  t: (key: string) => key,
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  track: () => undefined,
  darkMode: false,
  appSettings: { entityDetails: dynamicSettings.entityDetails, questions: { showCategoryTags: false } }
};
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));

installResizeObserver();

const { default: EntityComparison } = await import('./EntityComparison.svelte');

const root = new DataRoot();
root.provideQuestionData({
  categories: [
    { id: 'about', name: 'About', type: 'info', order: 1 },
    { id: 'views', name: 'Views', type: 'opinion', order: 2 }
  ],
  questions: [
    { id: 'job', name: 'Occupation', type: QUESTION_TYPE.Text, categoryId: 'about' },
    { id: 'motto', name: 'Motto', type: QUESTION_TYPE.Text, categoryId: 'about' },
    {
      id: 'order',
      name: 'Dearest',
      type: QUESTION_TYPE.PreferenceOrder,
      categoryId: 'about',
      choices: [
        { id: 'sea', label: 'Sea' },
        { id: 'sky', label: 'Sky' }
      ]
    },
    { id: 'tax', name: 'Lower taxes?', type: QUESTION_TYPE.Boolean, categoryId: 'views' },
    { id: 'war', name: 'Join in?', type: QUESTION_TYPE.Boolean, categoryId: 'views' }
  ]
});
root.provideEntityData([
  {
    type: 'candidate',
    id: 'ada',
    firstName: 'Ada',
    lastName: 'Alpha',
    answers: { job: { value: 'Baker' }, order: { value: ['sky', 'sea'] }, tax: { value: true } }
  },
  { type: 'alliance', id: 'red', name: 'Red' },
  { type: 'candidate', id: 'bo', firstName: 'Bo', lastName: 'Beta', answers: { tax: { value: false } } }
]);

let teardown: (() => void) | undefined;
afterEach(() => teardown?.());

function render(props: Partial<EntityComparisonProps> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(EntityComparison, {
    target,
    props: {
      entities: ['ada', 'bo'].map((id) => root.getEntity('candidate', id)),
      infoQuestions: ['job', 'motto', 'order'].map((id) => root.getQuestion(id)),
      questions: [root.getQuestion('tax')],
      ...props
    }
  });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return target;
}

describe('EntityComparison', () => {
  it('tells what each entity has answered to the info questions that any of them has', () => {
    const rows = [...render().querySelectorAll('[data-testid="entity-info-table"] li')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Occupation');
    expect([...rows[0].querySelectorAll(':scope > div > div')].map((cell) => cell.textContent?.trim())).toEqual([
      'Ada Alpha Baker',
      'Bo Beta common.missingAnswer'
    ]);
  });

  it('has one column of rank numbers for the rankings of all', () => {
    const table = render().querySelector('[data-testid="entity-info-table"] [data-testid="ranking-compare"]')!;
    const rows = [...table.querySelectorAll('[data-testid="ranking-compare-row"]')];
    expect(rows.map((row) => row.querySelectorAll('th').length)).toEqual([1, 1]);
    expect([...rows[0].querySelectorAll('td')].map((cell) => cell.textContent?.trim())).toEqual([
      'Sky',
      'common.missingAnswer'
    ]);
  });

  it('has the scores of matched entities first, by category when there are several', () => {
    const matches = ['ada', 'bo'].map(
      (id) =>
        new Match({
          distance: 0.2,
          target: root.getEntity('candidate', id),
          subMatches: ['about', 'views'].map(
            (category) => new SubMatch({ distance: 0.3, questionGroup: root.getQuestionCategory(category) })
          )
        })
    );
    const target = render({ entities: matches });
    const rows = [...target.querySelectorAll('[data-testid="entity-scores-table"] li')];
    expect(rows.map((row) => row.querySelector('h3')?.textContent)).toEqual([
      'Components.matchScore.label',
      'About',
      'Views'
    ]);
    expect(rows[1].querySelector('[role=meter]')?.getAttribute('aria-valuenow')).toBe('70');
  });

  it('offers the orders in the heading of the opinions, which are without headings in any but that by category', async () => {
    const onOrder = vi.fn();
    const questions = [root.getQuestion('tax'), root.getQuestion('war')];
    context.appSettings.questions.showCategoryTags = true;
    const props = { questions, orders: [QUESTION_ORDER.Category, QUESTION_ORDER.Difference], onOrder };
    const target = render(props);
    expect(target.querySelector('[data-testid="opinion-question-category"]')).not.toBeNull();
    target.querySelector<HTMLElement>('[data-testid="entity-comparison-order"]')!.click();
    await tick();
    target.querySelector<HTMLElement>('[data-testid="menu-item-difference"]')!.click();
    expect(onOrder).toHaveBeenCalledExactlyOnceWith('difference');
    teardown?.();
    const across = render({ ...props, order: QUESTION_ORDER.Difference });
    context.appSettings.questions.showCategoryTags = false;
    expect(across.querySelector('[data-testid="opinion-question-category"]')).toBeNull();
  });

  it('names the button that chooses the order with its label and the order', () => {
    const questions = [root.getQuestion('tax'), root.getQuestion('war')];
    const target = render({ questions, orders: [QUESTION_ORDER.Category, QUESTION_ORDER.Weight] });
    expect(target.querySelector('[data-testid="entity-comparison-order"]')?.getAttribute('aria-label')).toBe(
      'common.labelAndValue'
    );
  });

  it('shows the contents set for the type of the entities, which for alliances have no opinions', () => {
    const target = render({ entities: [root.getEntity('alliance', 'red')], questions: [] });
    expect([...target.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
      'bookmarks.compare.basicInfo'
    ]);
  });

  it('opens the entity whose marker is pressed, by the pointer alone', () => {
    const onOpenEntity = vi.fn();
    const marker = render({ onOpenEntity }).querySelector('[data-marker="bo"]')!;
    marker.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(onOpenEntity).not.toHaveBeenCalled();
    marker.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onOpenEntity).toHaveBeenCalledExactlyOnceWith(root.getEntity('candidate', 'bo'));
  });

  it('has both parts open under headings that fold them', () => {
    const target = render();
    const headings = [...target.querySelectorAll('h2 button')];
    expect(headings.map((heading) => heading.getAttribute('aria-expanded'))).toEqual(['true', 'true']);
    expect(target.querySelector('[data-question="tax"]')).not.toBeNull();
  });

  it('has no WCAG 2.1 A or AA violation', async () => {
    await expectNoAxeViolations(render());
  });
});
