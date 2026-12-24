/**
 * `ReorderSession` apart from the page: entering with the stored order, one-step moves with their announcements and focus, and the save, stale, failed, discard and reload paths that keep or end reorder mode.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReorderSession } from './reorderSession.svelte';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { ReorderOutcome } from './reorderSession.svelte';

const VERSION = '2026-12-13T10:00:00.123456+00:00';

function category(id: string, sort_order: number): AdminQuestionCategoryRow {
  return {
    id,
    external_id: null,
    name: { en: id },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order,
    draft: false,
    updated_at: VERSION,
    category_type: 'opinion'
  };
}

function question(id: string, category_id: string, sort_order: number): AdminQuestionRow {
  return {
    id,
    external_id: null,
    name: { en: id },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order,
    draft: false,
    updated_at: VERSION,
    category_id,
    type: 'singleChoiceOrdinal',
    choices: null
  };
}

const CATEGORIES = [category('ca', 1), category('cb', 2)];
const QUESTIONS = [question('q1', 'ca', 1), question('q2', 'cb', 2), question('q3', 'cb', 3)];

/** Reorder questions and Save order, the buttons that take focus when the mode ends or a save is refused. */
function mountButtons(): { reorderButton: HTMLButtonElement; saveOrder: HTMLButtonElement } {
  const reorderButton = document.createElement('button');
  reorderButton.id = 'reorder';
  const saveOrder = document.createElement('button');
  saveOrder.id = 'save-order';
  document.body.append(reorderButton, saveOrder);
  return { reorderButton, saveOrder };
}

function setup(outcomes: Array<ReorderOutcome> = ['saved']) {
  let call = 0;
  const postReorder = vi.fn(async () => outcomes[Math.min(call++, outcomes.length - 1)]);
  const refresh = vi.fn(async () => {});
  const announce = vi.fn();
  const session = new ReorderSession({
    rows: () => ({ categories: CATEGORIES, questions: QUESTIONS }),
    announce,
    t: (key, params) => (params ? `${key}${JSON.stringify(params)}` : key),
    nameOf: (kind, id) => `${kind} ${id}`,
    postReorder,
    refresh,
    ids: { reorderButton: 'reorder', saveOrder: 'save-order' }
  });
  return { session, postReorder, refresh, announce, ...mountButtons() };
}

/** The ids of an arrangement's categories and their questions. */
function order(session: ReorderSession): Array<[string, Array<string>]> {
  return session.arrangement.categories.map(({ id, questionIds }) => [id, questionIds]);
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ReorderSession', () => {
  it('enters with the stored order and nothing changed', async () => {
    const { session } = setup();
    expect(session.reordering).toBe(false);
    await session.enter();
    expect(session.reordering).toBe(true);
    expect(order(session)).toEqual([
      ['ca', ['q1']],
      ['cb', ['q2', 'q3']]
    ]);
    expect(session.changed).toBe(false);
  });

  it('moves a category one step, announces it and focuses its Move button', async () => {
    const { session, announce } = setup();
    await session.enter();
    const root = document.createElement('div');
    root.innerHTML =
      '<button data-zone="categories" data-index="0" data-move="up"></button><button data-zone="categories" data-index="0" data-move="down"></button>';
    document.body.append(root);
    session.root = root;
    session.moveCategoryOneStep('cb', 'up');
    expect(order(session).map(([id]) => id)).toEqual(['cb', 'ca']);
    expect(session.changed).toBe(true);
    await vi.waitFor(() => expect(announce).toHaveBeenCalledOnce());
    expect(announce).toHaveBeenCalledWith(
      'adminApp.questions.reorder.movedCategory{"category":"category cb","position":1,"count":2}'
    );
    expect(document.activeElement).toBe(root.querySelector('[data-move="up"]'));
  });

  it('moves a question within its category only, and ignores a move past the edge', async () => {
    const { session, announce } = setup();
    await session.enter();
    session.moveQuestionOneStep('cb', 'q3', 'up');
    expect(order(session)).toEqual([
      ['ca', ['q1']],
      ['cb', ['q3', 'q2']]
    ]);
    await vi.waitFor(() =>
      expect(announce).toHaveBeenCalledWith(
        'adminApp.questions.reorder.movedQuestion{"question":"question q3","position":1,"count":2,"category":"category cb"}'
      )
    );
    session.moveQuestionOneStep('ca', 'q1', 'up');
    expect(order(session)[0]).toEqual(['ca', ['q1']]);
  });

  it('saves the whole order once, reloads, ends reorder mode and focuses Reorder questions', async () => {
    const { session, postReorder, refresh, reorderButton } = setup(['saved']);
    await session.enter();
    session.moveCategoryOneStep('cb', 'up');
    expect(await session.save()).toBe(true);
    expect(postReorder).toHaveBeenCalledExactlyOnceWith([
      { category_id: 'cb', question_ids: ['q2', 'q3'] },
      { category_id: 'ca', question_ids: ['q1'] }
    ]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(session.reordering).toBe(false);
    expect(session.status).toBeNull();
    expect(document.activeElement).toBe(reorderButton);
  });

  it('posts nothing while the order is unchanged', async () => {
    const { session, postReorder } = setup();
    await session.enter();
    expect(await session.save()).toBe(false);
    expect(postReorder).not.toHaveBeenCalled();
  });

  it.each([
    ['failed', false],
    ['stale', true]
  ] as const)(
    'keeps reorder mode and the arrangement after a %s save, with focus on Save order',
    async (outcome, stale) => {
      const { session, refresh, saveOrder } = setup([outcome]);
      await session.enter();
      session.moveCategoryOneStep('cb', 'up');
      expect(await session.save()).toBe(false);
      expect(session.reordering).toBe(true);
      expect(order(session).map(([id]) => id)).toEqual(['cb', 'ca']);
      expect(session.status).toEqual({ text: `adminApp.questions.reorder.${outcome}`, error: true, stale });
      expect(session.saving).toBe(false);
      expect(refresh).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(saveOrder);
    }
  );

  it('reloads after a stale refusal and ends reorder mode', async () => {
    const { session, refresh, reorderButton } = setup(['stale']);
    await session.enter();
    session.moveCategoryOneStep('cb', 'up');
    await session.save();
    await session.reload();
    expect(refresh).toHaveBeenCalledOnce();
    expect(session.reordering).toBe(false);
    expect(session.status).toBeNull();
    expect(document.activeElement).toBe(reorderButton);
  });

  it('discards the new order and enters again with the stored one', async () => {
    const { session, postReorder, reorderButton } = setup();
    await session.enter();
    session.moveCategoryOneStep('cb', 'up');
    await session.discard();
    expect(session.reordering).toBe(false);
    expect(session.changed).toBe(false);
    expect(postReorder).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(reorderButton);
    await session.enter();
    expect(order(session).map(([id]) => id)).toEqual(['ca', 'cb']);
  });

  it('holds every move while a save is pending', async () => {
    let answer!: (outcome: ReorderOutcome) => void;
    mountButtons();
    const pending = new ReorderSession({
      rows: () => ({ categories: CATEGORIES, questions: QUESTIONS }),
      announce: vi.fn(),
      t: (key) => key,
      nameOf: (_, id) => id,
      postReorder: () => new Promise((resolve) => (answer = resolve)),
      refresh: async () => {},
      ids: { reorderButton: 'reorder', saveOrder: 'save-order' }
    });
    await pending.enter();
    pending.moveCategoryOneStep('cb', 'up');
    const saved = pending.save();
    expect(pending.saving).toBe(true);
    pending.moveCategoryOneStep('ca', 'up');
    await pending.discard();
    expect(order(pending).map(([id]) => id)).toEqual(['cb', 'ca']);
    expect(pending.reordering).toBe(true);
    answer('saved');
    expect(await saved).toBe(true);
  });
});
