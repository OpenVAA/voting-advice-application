import { describe, expect, it, vi } from 'vitest';
import { withAnswerSaveHook } from './answerSaveHook';
import type { SaveAnswersResult } from '#lib/contexts/contestant/entityUserDataState.type.ts';
import type { AutosaveAnswerStore } from './answerSaveHook';

/**
 * A stored write is reported once, a refused, unverified or throwing write is not, and every other member reads and writes through the store.
 */

function storeWith(save: (ids: ReadonlyArray<string>) => Promise<SaveAnswersResult>): AutosaveAnswerStore & {
  unsavedQuestionIds: Array<string>;
} {
  return {
    setAnswer: vi.fn(),
    answerSaver: vi.fn(() => save),
    current: undefined,
    unsavedProperties: [],
    unsavedQuestionIds: []
  };
}

describe('withAnswerSaveHook', () => {
  it('reports a stored write once and passes its result on', async () => {
    const onSaved = vi.fn();
    const save = vi.fn(async () => ({ type: 'success' }) as const);
    const wrapped = withAnswerSaveHook(storeWith(save), onSaved);

    await expect(wrapped.answerSaver()(['q1'])).resolves.toEqual({ type: 'success' });

    expect(save).toHaveBeenCalledWith(['q1']);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it.each([['changed'], ['failure']] as const)('reports nothing for a write that ends %s', async (type) => {
    const onSaved = vi.fn();
    const wrapped = withAnswerSaveHook(
      storeWith(async () => ({ type })),
      onSaved
    );

    await expect(wrapped.answerSaver()(['q1'])).resolves.toEqual({ type });

    expect(onSaved).not.toHaveBeenCalled();
  });

  it('reports nothing for a write that throws, and lets the error through', async () => {
    const onSaved = vi.fn();
    const error = new Error('locked');
    const wrapped = withAnswerSaveHook(
      storeWith(async () => {
        throw error;
      }),
      onSaved
    );

    await expect(wrapped.answerSaver()(['q1'])).rejects.toBe(error);

    expect(onSaved).not.toHaveBeenCalled();
  });

  it('takes the saver when answerSaver is called, and reads and writes everything else through the store', () => {
    const store = storeWith(async () => ({ type: 'success' }));
    const wrapped = withAnswerSaveHook(store, vi.fn());

    expect(store.answerSaver).not.toHaveBeenCalled();
    wrapped.answerSaver();
    expect(store.answerSaver).toHaveBeenCalledTimes(1);

    wrapped.setAnswer('q1', { value: 1 });
    expect(store.setAnswer).toHaveBeenCalledWith('q1', { value: 1 });

    store.unsavedQuestionIds = ['q2'];
    expect(wrapped.unsavedQuestionIds).toEqual(['q2']);
  });
});
