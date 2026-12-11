/**
 * The autosave helper over a fake answer store: what `stage` drafts and writes, the status of a question, the one more write a stage during a write makes, the entity it is made to and when a draft changed since the last stage skips it, the failure path, the refusal of a write over an entity changed elsewhere and its one re-save, and which drafts the helper covers.
 *
 * The fake store's `current` and `unsavedQuestionIds` are reactive state the cases change, as the real store's are. Its writes, through `saveAnswers` or a saver from `answerSaver`, return promises the cases settle by hand, and each records the entity it is made to: the one loaded when `saveAnswers` is called, the one loaded when `answerSaver` was called for a saver.
 */

import { log } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
import { createAnswerAutosave } from './answerAutosave.svelte';
import type { LocalizedAnswer } from '@openvaa/app-shared';
import type { AnswerAutosave } from './answerAutosave.svelte';

type Answers = Record<string, LocalizedAnswer | null>;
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

function setup(onFailed?: Parameters<typeof createAnswerAutosave>[0]['onFailed']) {
  let draft = $state<Answers>({});
  /** The entity the fake store has loaded, `undefined` once it is left. */
  let loaded: string | undefined = 'A';
  const writes = new Array<ReturnType<typeof deferred<WriteResult>>>();
  /** The entity each write was made to, in the order of the writes. */
  const writtenEntities = new Array<string>();
  /** Every write, whether made through `saveAnswers` or through a saver from `answerSaver`. */
  const saveAnswers = vi.fn((_questionIds: ReadonlyArray<string>) => {
    const write = deferred<WriteResult>();
    writes.push(write);
    return write.promise;
  });
  /** A write to `entity`, refused as the real store refuses it when no entity is bound. */
  function writeTo(entity: string | undefined, questionIds: ReadonlyArray<string>): Promise<WriteResult> {
    if (entity === undefined) return Promise.reject(new Error('saveAnswers called before user data loaded'));
    writtenEntities.push(entity);
    return saveAnswers(questionIds);
  }
  const userData = {
    get current() {
      return { entity: { type: 'candidate', id: loaded, answers: { ...draft } } };
    },
    get unsavedQuestionIds() {
      return Object.keys(draft);
    },
    setAnswer: vi.fn((id: string, answer: LocalizedAnswer | null) => {
      draft = { ...draft, [id]: answer };
    }),
    saveAnswers: (questionIds: ReadonlyArray<string>) => writeTo(loaded, questionIds),
    answerSaver: vi.fn(() => {
      const bound = loaded;
      return (questionIds: ReadonlyArray<string>) => writeTo(bound, questionIds);
    })
  };
  let autosave!: AnswerAutosave;
  cleanup = $effect.root(() => {
    autosave = createAnswerAutosave({ userData: userData as never, onFailed });
  });
  return {
    autosave,
    userData,
    saveAnswers,
    writes,
    writtenEntities,
    /** Load another entity, or leave the loaded one with `undefined`. */
    load: (entity: string | undefined) => (loaded = entity),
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
  it.each([
    ['is not verified', false, (write: ReturnType<typeof deferred<WriteResult>>) => write.resolve({ type: 'failure' })],
    [
      'is refused for the lock',
      true,
      (write: ReturnType<typeof deferred<WriteResult>>) => write.reject(new AnswersLockedError())
    ],
    ['throws', false, (write: ReturnType<typeof deferred<WriteResult>>) => write.reject(new Error('boom'))]
  ] as const)('tells onFailed when a write %s, and whether the lock refused it', async (_, byLock, fail) => {
    const onFailed = vi.fn();
    const { autosave, writes } = setup(onFailed);
    autosave.stage('q', { value: 'a' });
    fail(writes[0]);
    await settle();
    expect(onFailed).toHaveBeenCalledExactlyOnceWith('q', { refusedByLock: byLock });
  });

  it('tells onFailed nothing when a write is stored or refused as changed elsewhere', async () => {
    const onFailed = vi.fn();
    const { autosave, writes } = setup(onFailed);
    autosave.stage('q', { value: 'a' });
    writes[0].resolve({ type: 'changed' });
    autosave.stage('r', { value: 'b' });
    writes[1].resolve({ type: 'success' });
    await settle();
    expect(onFailed).not.toHaveBeenCalled();
  });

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

  it('stages the deletion of a stored answer as null, covers it while drafted and says saving and then saved', async () => {
    const { autosave, userData, saveAnswers, writes, clearDraft } = setup();
    autosave.stage('q', null);
    flushSync();
    expect(userData.setAnswer).toHaveBeenCalledWith('q', null);
    expect(saveAnswers).toHaveBeenCalledExactlyOnceWith(['q']);
    expect(autosave.status('q')).toBe('saving');
    expect(autosave.handles('q')).toBe(true);
    expect(autosave.keptIds).toEqual(['q']);
    expect(autosave.lastStaged('q')).toBeNull();
    clearDraft('q');
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(autosave.status('q')).toBe('saved');
    expect(autosave.lastStaged('q')).toBeUndefined();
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

  it('makes no more write when the draft was deleted after the last stage while its entity is still loaded', async () => {
    const { autosave, userData, saveAnswers, writes } = setup();
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    userData.setAnswer('q', null);
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    expect(autosave.handles('q')).toBe(false);
    expect(userData.current.entity.answers).toEqual({ q: null });
  });

  it('still makes the one more write when the draft changed after the last stage once another entity is loaded', async () => {
    const { autosave, userData, writes, writtenEntities, load } = setup();
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    load('B');
    userData.setAnswer('q', null);
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(writtenEntities).toEqual(['A', 'A']);
    writes[1].resolve({ type: 'success' });
    await settle();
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
  it('makes the write after a running one to the entity the text was staged on, though another entity is loaded by then', async () => {
    const { autosave, userData, writes, writtenEntities, load } = setup();
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    load('B');
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(userData.answerSaver).toHaveBeenCalledTimes(2);
    expect(writtenEntities).toEqual(['A', 'A']);
    writes[1].resolve({ type: 'success' });
    await settle();
    expect(autosave.status('q')).toBe('saved');
  });

  it('makes the write after a running one to the entity the text was staged on, though that entity was left, and says saved', async () => {
    const { autosave, writes, writtenEntities, load } = setup();
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    load(undefined);
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(writtenEntities).toEqual(['A', 'A']);
    writes[1].resolve({ type: 'success' });
    await settle();
    expect(autosave.status('q')).toBe('saved');
  });

  it('binds the write of saveAgain to the entity loaded when saveAgain is asked', async () => {
    const { autosave, userData, writes, writtenEntities } = setup();
    autosave.stage('q', { value: 'a' });
    writes[0].resolve({ type: 'changed' });
    await settle();
    expect(userData.answerSaver).toHaveBeenCalledTimes(1);
    autosave.saveAgain('q');
    flushSync();
    expect(userData.answerSaver).toHaveBeenCalledTimes(2);
    expect(writtenEntities).toEqual(['A', 'A']);
    writes[1].resolve({ type: 'success' });
    await settle();
  });
});
