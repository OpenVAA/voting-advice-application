/**
 * The autosave helper over a fake answer store: what `stage` drafts and writes, the status of a question, the one more write a stage during a write makes, the failure path, the refusal of a write over an entity changed elsewhere and its one re-save, and which drafts the helper covers.
 *
 * The fake store's `current` and `unsavedQuestionIds` are reactive state the cases change, as the real store's are, and its `saveAnswers` returns promises the cases settle by hand.
 */

import { log } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnswerAutosave } from './answerAutosave.svelte';
import type { LocalizedAnswer } from '@openvaa/app-shared';
import type { AnswerAutosave } from './answerAutosave.svelte';

type Answers = Record<string, LocalizedAnswer>;
type WriteResult = { type: 'success' } | { type: 'failure' } | { type: 'changed' };

/** A promise a case settles by hand. */
function deferred<TValue>() {
  let resolve!: (value: TValue) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<TValue>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Let pending promise callbacks run. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

let cleanup: (() => void) | undefined;

beforeEach(() => {
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
});

function setup() {
  let draft = $state<Answers>({});
  const writes = new Array<ReturnType<typeof deferred<WriteResult>>>();
  const saveAnswers = vi.fn(() => {
    const write = deferred<WriteResult>();
    writes.push(write);
    return write.promise;
  });
  const userData = {
    get current() {
      return { entity: { answers: { ...draft } } };
    },
    get unsavedQuestionIds() {
      return Object.keys(draft);
    },
    setAnswer: vi.fn((id: string, answer: LocalizedAnswer) => {
      draft = { ...draft, [id]: answer };
    }),
    saveAnswers
  };
  let autosave!: AnswerAutosave;
  cleanup = $effect.root(() => {
    autosave = createAnswerAutosave({ userData: userData as never });
  });
  return {
    autosave,
    userData,
    saveAnswers,
    writes,
    /** Replace a question's draft, as another edit would. */
    setDraft: (id: string, answer: LocalizedAnswer) => (draft = { ...draft, [id]: answer }),
    /** Remove a question's draft, as a stored write does. */
    clearDraft: (id: string) => {
      const { [id]: _removed, ...rest } = draft;
      draft = rest;
    }
  };
}

describe('createAnswerAutosave', () => {
  it('drafts a staged answer and writes it, saying saving and then saved', async () => {
    const { autosave, userData, saveAnswers, writes, clearDraft } = setup();
    autosave.stage('q', { value: 'a' });
    flushSync();
    expect(userData.setAnswer).toHaveBeenCalledWith('q', { value: 'a' });
    expect(saveAnswers).toHaveBeenCalledWith(['q']);
    expect(autosave.status('q')).toBe('saving');
    clearDraft('q');
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(autosave.status('q')).toBe('saved');
  });

  it('makes exactly one more write for any stages made while a write runs', async () => {
    const { autosave, saveAnswers, writes } = setup();
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    autosave.stage('q', { value: 'abc' });
    flushSync();
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(saveAnswers).toHaveBeenCalledTimes(2);
    writes[1].resolve({ type: 'success' });
    await settle();
    expect(saveAnswers).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      'resolves a failure',
      (write: { resolve: (v: { type: 'failure' }) => void; reject: (e: unknown) => void }) =>
        write.resolve({ type: 'failure' })
    ],
    [
      'throws',
      (write: { resolve: (v: { type: 'failure' }) => void; reject: (e: unknown) => void }) =>
        write.reject(new Error('down'))
    ]
  ])('says failed and keeps the draft when the write %s, and the next stage writes again', async (_, fail) => {
    const { autosave, userData, saveAnswers, writes } = setup();
    autosave.stage('q', { value: 'a' });
    fail(writes[0]);
    await settle();
    expect(autosave.status('q')).toBe('failed');
    expect(userData.unsavedQuestionIds).toEqual(['q']);
    expect(autosave.handles('q')).toBe(true);
    autosave.stage('q', { value: 'ab' });
    flushSync();
    expect(saveAnswers).toHaveBeenCalledTimes(2);
  });

  it('covers a draft only while it is what was last staged', async () => {
    const { autosave, setDraft, writes } = setup();
    expect(autosave.handles('q')).toBe(false);
    autosave.stage('q', { value: '1', info: { en: 'why' } });
    flushSync();
    expect(autosave.handles('q')).toBe(true);
    expect(autosave.keptIds).toEqual(['q']);
    setDraft('q', { value: '2', info: { en: 'why' } });
    flushSync();
    expect(autosave.handles('q')).toBe(false);
    expect(autosave.keptIds).toEqual([]);
    writes[0].resolve({ type: 'success' });
    await settle();
  });

  it('drops its record of a question once a stored write left no draft of it', async () => {
    const { autosave, writes, clearDraft } = setup();
    autosave.stage('q', { value: 'a' });
    clearDraft('q');
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(autosave.lastStaged('q')).toBeUndefined();
    expect(autosave.keptIds).toEqual([]);
  });

  it('says changed and keeps the draft when the entity changed elsewhere, and writes nothing more on its own', async () => {
    const { autosave, userData, saveAnswers, writes } = setup();
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    writes[0].resolve({ type: 'changed' });
    await settle();
    expect(autosave.status('q')).toBe('changed');
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    expect(userData.current.entity.answers).toEqual({ q: { value: 'ab' } });
    expect(autosave.handles('q')).toBe(true);
  });

  it('saves a changed question again on saveAgain and then says saved', async () => {
    const { autosave, saveAnswers, writes, clearDraft } = setup();
    autosave.stage('q', { value: 'a' });
    writes[0].resolve({ type: 'changed' });
    await settle();
    autosave.saveAgain('q');
    flushSync();
    expect(saveAnswers).toHaveBeenCalledTimes(2);
    expect(saveAnswers).toHaveBeenLastCalledWith(['q']);
    expect(autosave.status('q')).toBe('saving');
    clearDraft('q');
    writes[1].resolve({ type: 'success' });
    await settle();
    expect(autosave.status('q')).toBe('saved');
  });

  it('writes nothing on saveAgain for a question with no draft it covers', () => {
    const { autosave, saveAnswers } = setup();
    autosave.saveAgain('q');
    flushSync();
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(autosave.status('q')).toBe('idle');
  });
});
