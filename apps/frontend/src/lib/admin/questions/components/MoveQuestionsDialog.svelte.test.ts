/**
 * `MoveQuestionsDialog.svelte`, mounted for real against a fake context whose `t` returns its key: the categories it offers, with and without one the questions are all in, and what choosing one answers.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';

const context = {
  t: (key: string) => key,
  get locale() {
    return 'en';
  }
};

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));

const { default: MoveQuestionsDialog } = await import('./MoveQuestionsDialog.svelte');

function category(id: string): AdminQuestionCategoryRow {
  return {
    id,
    external_id: null,
    name: { en: `Category ${id}` },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: null,
    draft: false,
    updated_at: '2026-12-14T10:00:00.123456+00:00',
    category_type: 'opinion'
  };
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
});

function render() {
  const onMove = vi.fn();
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(MoveQuestionsDialog, {
    target,
    props: {
      categories: [category('a'), category('b')],
      onMove,
      onCreateCategory: async () => ({ id: 'new' })
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { component, onMove };
}

function options(): Array<HTMLElement> {
  return [...document.querySelectorAll<HTMLElement>('[data-testid="admin-questions-move-category"]')];
}

describe('MoveQuestionsDialog', () => {
  it('offers every category for questions of several, and answers the one chosen', async () => {
    const { component, onMove } = render();
    component.open(['q1', 'q2']);
    flushSync();
    expect(options().map((option) => option.querySelector('span')?.textContent)).toEqual(['Category a', 'Category b']);
    await expectNoAxeViolations(document.body);
    options()[1].click();
    expect(onMove).toHaveBeenCalledWith(['q1', 'q2'], 'b');
  });

  it('leaves out the category the questions are all in, until it is opened for others', () => {
    const { component } = render();
    component.open(['q1'], 'a');
    flushSync();
    expect(options().map((option) => option.querySelector('span')?.textContent)).toEqual(['Category b']);
    component.open(['q1', 'q2']);
    flushSync();
    expect(options()).toHaveLength(2);
  });
});
