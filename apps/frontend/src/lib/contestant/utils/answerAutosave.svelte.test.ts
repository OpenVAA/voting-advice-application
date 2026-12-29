/**
 * The autosave helper over a fake answer store: what `stage` drafts and writes, the status of a question, the one more write a stage during a write makes, the entity it is made to and when a draft changed since the last stage skips it, the failure path, the report of each stored write, the refusal of a write over an entity changed elsewhere and its one re-save, the refusal of an answer outside its question's limit, which drafts the helper covers, and whether anything else is unsaved. Then the stager over the autosave: the open answer it holds before an answer and stores with it, the selection outside its limits it does not store, the emptied ranking it deletes, and what it says it holds.
 *
 * The fake store's `current` and `unsavedQuestionIds` are reactive state the cases change, as the real store's are. Its writes, through `saveAnswers` or a saver from `answerSaver`, return promises the cases settle by hand, and each records the entity it is made to: the one loaded when `saveAnswers` is called, the one loaded when `answerSaver` was called for a saver.
 */

import { log } from '@openvaa/app-shared';
import { OBJECT_TYPE } from '@openvaa/data';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
import { createAnswerAutosave, createOpinionAnswerStager } from './answerAutosave.svelte';
import type { LocalizedAnswer } from '@openvaa/app-shared';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { SaveAnswersResult } from '#lib/contexts/contestant/entityUserDataState.type.ts';
import type { AnswerAutosave } from './answerAutosave.svelte';

type Answers = Record<string, LocalizedAnswer | null>;
type WriteResult = SaveAnswersResult;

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

function setup(
  onFailed?: Parameters<typeof createAnswerAutosave>[0]['onFailed'],
  onSaved?: Parameters<typeof createAnswerAutosave>[0]['onSaved']
) {
  let draft = $state<Answers>({});
  let properties = $state<Array<string>>([]);
  /** The answers the fake store holds as stored. */
  let saved = $state<Answers>({});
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
    get unsavedProperties() {
      return properties;
    },
    get savedEntityData() {
      return { answers: { ...saved } };
    },
    setAnswer: vi.fn((id: string, answer: LocalizedAnswer | null) => {
      draft = { ...draft, [id]: answer };
    }),
    saveAnswers: (questionIds: ReadonlyArray<string>) => writeTo(loaded, questionIds),
    resetAnswer: vi.fn((id: string) => {
      const { [id]: _removed, ...rest } = draft;
      draft = rest;
    }),
    answerSaver: vi.fn(() => {
      const bound = loaded;
      return (questionIds: ReadonlyArray<string>) => writeTo(bound, questionIds);
    })
  };
  let autosave!: AnswerAutosave;
  cleanup = $effect.root(() => {
    autosave = createAnswerAutosave({ userData: userData as never, onFailed, onSaved });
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
    /** Replace a question's stored answer. */
    setSaved: (id: string, answer: LocalizedAnswer) => (saved = { ...saved, [id]: answer }),
    /** Replace the staged properties, as an edit of a property would. */
    setProperties: (names: Array<string>) => (properties = names),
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

  it('tells onSaved of each stored write, including the one more write a stage during a write makes, and of no other', async () => {
    const onSaved = vi.fn();
    const { autosave, writes } = setup(undefined, onSaved);
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(onSaved).toHaveBeenCalledExactlyOnceWith('q');
    writes[1].resolve({ type: 'success' });
    await settle();
    expect(onSaved.mock.calls).toEqual([['q'], ['q']]);

    autosave.stage('r', { value: 'b' });
    writes[2].resolve({ type: 'failure' });
    autosave.stage('s', { value: 'c' });
    writes[3].resolve({ type: 'changed' });
    autosave.stage('t', { value: 'd' });
    writes[4].reject(new Error('down'));
    await settle();
    expect(onSaved).toHaveBeenCalledTimes(2);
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
    expect(autosave.covers('q')).toBe(true);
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
    expect(autosave.covers('q')).toBe(true);
    expect(autosave.coveredIds).toEqual(['q']);
    clearDraft('q');
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(autosave.status('q')).toBe('saved');
    expect(autosave.coveredIds).toEqual([]);
  });

  it('covers a draft only while it is what was last staged', async () => {
    const { autosave, setDraft, writes } = setup();
    expect(autosave.covers('q')).toBe(false);
    autosave.stage('q', { value: '1', info: { en: 'why' } });
    flushSync();
    expect(autosave.covers('q')).toBe(true);
    expect(autosave.coveredIds).toEqual(['q']);
    setDraft('q', { value: '2', info: { en: 'why' } });
    flushSync();
    expect(autosave.covers('q')).toBe(false);
    expect(autosave.coveredIds).toEqual([]);
    writes[0].resolve({ type: 'success' });
    await settle();
  });

  it('says whether anything is unsaved that it does not cover', async () => {
    const { autosave, setDraft, writes } = setup();
    expect(autosave.hasOtherUnsaved).toBe(false);
    autosave.stage('q', { value: '1' });
    flushSync();
    expect(autosave.hasOtherUnsaved).toBe(false);
    setDraft('r', { value: '2' });
    flushSync();
    expect(autosave.hasOtherUnsaved).toBe(true);
    setDraft('q', { value: '3' });
    flushSync();
    expect(autosave.covers('q')).toBe(false);
    expect(autosave.hasOtherUnsaved).toBe(true);
    writes[0].resolve({ type: 'success' });
    await settle();
  });

  it('counts a staged property as unsaved that it does not cover', () => {
    const { autosave, setProperties } = setup();
    setProperties(['firstName']);
    flushSync();
    expect(autosave.hasOtherUnsaved).toBe(true);
  });

  it('drops its record of a question once a stored write left no draft of it', async () => {
    const { autosave, writes, clearDraft } = setup();
    autosave.stage('q', { value: 'a' });
    clearDraft('q');
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(autosave.coveredIds).toEqual([]);
  });

  it('makes no more write when the draft was deleted after the last stage while its entity is still loaded', async () => {
    const { autosave, userData, saveAnswers, writes } = setup();
    autosave.stage('q', { value: 'a' });
    autosave.stage('q', { value: 'ab' });
    userData.setAnswer('q', null);
    writes[0].resolve({ type: 'success' });
    await settle();
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    expect(autosave.covers('q')).toBe(false);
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
    expect(autosave.covers('q')).toBe(true);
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

  it('says that the answer is outside its limit, keeps the draft and writes nothing more on its own', async () => {
    const onFailed = vi.fn();
    const { autosave, userData, saveAnswers, writes } = setup(onFailed);
    autosave.stage('q', { value: 'abc' });
    writes[0].resolve({ type: 'answerOutsideLimit', questionId: 'q' });
    await settle();
    expect(autosave.status('q')).toBe('answerOutsideLimit');
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    expect(onFailed).not.toHaveBeenCalled();
    expect(userData.current.entity.answers).toEqual({ q: { value: 'abc' } });
    expect(autosave.covers('q')).toBe(true);
  });

  it('writes the answer staged while a write refused for the limit ran', async () => {
    const { autosave, saveAnswers, writes } = setup();
    autosave.stage('q', { value: 'abc' });
    autosave.stage('q', { value: 'ab' });
    writes[0].resolve({ type: 'answerOutsideLimit', questionId: 'q' });
    await settle();
    expect(saveAnswers).toHaveBeenCalledTimes(2);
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

  it('fails a write that has no entity bound to it, and writes it to no entity, not even the loaded one', async () => {
    const onFailed = vi.fn();
    const { autosave, userData, saveAnswers, writtenEntities } = setup(onFailed);
    userData.answerSaver.mockReturnValueOnce(undefined as never);
    autosave.stage('q', { value: 'a' });
    await settle();
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(writtenEntities).toEqual([]);
    expect(autosave.status('q')).toBe('failed');
    expect(onFailed).toHaveBeenCalledExactlyOnceWith('q', { refusedByLock: false });
    expect(log.error).toHaveBeenCalledWith(expect.stringContaining('Autosave of question q failed'));
  });
});

describe('createOpinionAnswerStager', () => {
  /** A multiple-choice question that takes two to three choices, as the stager reads it. */
  const MULTI = {
    id: 'm',
    objectType: OBJECT_TYPE.MultipleChoiceCategoricalQuestion,
    choices: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    minSelections: 2,
    maxSelections: 3,
    effectiveMinSelections: 2,
    effectiveMaxSelections: 3
  } as unknown as AnyQuestionVariant;
  /** A ranking question that takes a ranking of all its three choices and an open answer, as the stager reads it. */
  const RANKING = {
    id: 'r',
    objectType: OBJECT_TYPE.PreferenceOrderQuestion,
    choices: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    minSelections: null,
    maxSelections: null,
    effectiveMinSelections: 3,
    effectiveMaxSelections: 3,
    customData: { allowOpen: true }
  } as unknown as AnyQuestionVariant;
  /** A single-choice question. */
  const SINGLE = { id: 'q', objectType: OBJECT_TYPE.SingleChoiceOrdinalQuestion } as unknown as AnyQuestionVariant;

  function stagerSetup() {
    const store = setup();
    const stage = vi.spyOn(store.autosave, 'stage');
    let stager!: ReturnType<typeof createOpinionAnswerStager>;
    const cleanupStager = $effect.root(() => {
      stager = createOpinionAnswerStager(store.autosave, store.userData as never);
    });
    const cleanupAutosave = cleanup;
    cleanup = () => {
      cleanupStager();
      cleanupAutosave?.();
    };
    return { ...store, stage, stager };
  }

  it('stores a chosen answer over the one the store holds', () => {
    const { stager, stage, setDraft } = stagerSetup();
    setDraft('q', { value: 'old', info: { en: 'why' } });
    expect(stager.stageValue(SINGLE, 'new')).toBe(true);
    expect(stage).toHaveBeenCalledExactlyOnceWith('q', { value: 'new', info: { en: 'why' } });
    expect(stager.holds()).toBe(false);
  });

  it('holds an open answer written before an answer, and stores it with the answer once one is chosen', () => {
    const { stager, stage } = stagerSetup();
    stager.stageInfo('q', { en: 'because' });
    flushSync();
    expect(stage).not.toHaveBeenCalled();
    expect(stager.heldInfo('q')).toEqual({ en: 'because' });
    expect(stager.holds('q')).toBe(true);
    expect(stager.holds('r')).toBe(false);
    expect(stager.holds()).toBe(true);

    stager.stageValue(SINGLE, 'yes');
    flushSync();
    expect(stage).toHaveBeenCalledExactlyOnceWith('q', { value: 'yes', info: { en: 'because' } });
    expect(stager.heldInfo('q')).toBeUndefined();
    expect(stager.holds()).toBe(false);
  });

  it('stores an open answer at once while the question has an answer', () => {
    const { stager, stage, setDraft } = stagerSetup();
    setDraft('q', { value: 'yes' });
    stager.stageInfo('q', 'because');
    expect(stage).toHaveBeenCalledExactlyOnceWith('q', { value: 'yes', info: 'because' });
    expect(stager.holds()).toBe(false);
  });

  it('drops the held open answer for an empty one, so it holds nothing', () => {
    const { stager, stage } = stagerSetup();
    stager.stageInfo('q', { en: 'because' });
    stager.stageInfo('q', { en: '  ' });
    flushSync();
    expect(stage).not.toHaveBeenCalled();
    expect(stager.heldInfo('q')).toBeUndefined();
    expect(stager.holds()).toBe(false);
  });

  it('does not store a selection outside its limits, and remembers it until one inside them is chosen', () => {
    const { stager, stage } = stagerSetup();
    expect(stager.stageValue(MULTI, ['a'])).toBe(false);
    flushSync();
    expect(stage).not.toHaveBeenCalled();
    expect(stager.holds('m')).toBe(true);
    expect(stager.holds()).toBe(true);

    expect(stager.stageValue(MULTI, ['a', 'b'])).toBe(true);
    flushSync();
    expect(stage).toHaveBeenCalledExactlyOnceWith('m', { value: ['a', 'b'] });
    expect(stager.holds()).toBe(false);
  });

  it('stores a complete ranking at once, and holds an incomplete one unstored', () => {
    const { stager, stage } = stagerSetup();
    expect(stager.stageValue(RANKING, ['b', 'a'])).toBe(false);
    flushSync();
    expect(stage).not.toHaveBeenCalled();
    expect(stager.holds('r')).toBe(true);

    expect(stager.stageValue(RANKING, ['b', 'a', 'c'])).toBe(true);
    flushSync();
    expect(stage).toHaveBeenCalledExactlyOnceWith('r', { value: ['b', 'a', 'c'] });
    expect(stager.holds()).toBe(false);
  });

  it('deletes the stored answer of an emptied ranking and holds its open answer for the next ranking', () => {
    const { stager, stage, setSaved, setDraft } = stagerSetup();
    setSaved('r', { value: ['a', 'b', 'c'], info: { en: 'because' } });
    setDraft('r', { value: ['a', 'b', 'c'], info: { en: 'because' } });
    expect(stager.stageValue(RANKING, [])).toBe(true);
    flushSync();
    expect(stage).toHaveBeenCalledExactlyOnceWith('r', null);
    expect(stager.heldInfo('r')).toEqual({ en: 'because' });

    stager.stageValue(RANKING, ['c', 'b', 'a']);
    flushSync();
    expect(stage).toHaveBeenLastCalledWith('r', { value: ['c', 'b', 'a'], info: { en: 'because' } });
    expect(stager.holds()).toBe(false);
  });

  it('drops the draft of an emptied ranking that has no stored answer, and stores nothing', () => {
    const { stager, stage, userData } = stagerSetup();
    stager.stageValue(RANKING, ['a']);
    expect(stager.stageValue(RANKING, [])).toBe(false);
    flushSync();
    expect(stage).not.toHaveBeenCalled();
    expect(userData.resetAnswer).toHaveBeenCalledExactlyOnceWith('r');
    expect(stager.holds()).toBe(false);
  });

  it('drops everything it holds on drop', () => {
    const { stager } = stagerSetup();
    stager.stageInfo('q', 'because');
    stager.stageValue(MULTI, ['a', 'b', 'c', 'd']);
    flushSync();
    expect(stager.holds()).toBe(true);
    stager.drop();
    flushSync();
    expect(stager.holds()).toBe(false);
    expect(stager.heldInfo('q')).toBeUndefined();
  });
});
