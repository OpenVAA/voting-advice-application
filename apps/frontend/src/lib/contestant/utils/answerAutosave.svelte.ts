import { log } from '@openvaa/app-shared';
import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
import type { LocalizedAnswer } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { EntityUserDataState, SaveAnswersResult } from '#lib/contexts/contestant/entityUserDataState.type.ts';

/**
 * Where the autosave of one question stands: nothing staged yet, a write running, the last write stored, the last write not stored, or the last write refused because the entity changed elsewhere since it was read. After `'changed'` the text is kept and the entity holds the data read again; one `saveAgain` stores the text.
 */
export type AutosaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'changed';

/**
 * The autosave of a page: answers staged through it are drafted and stored one question at a time, each with a status.
 */
export type AnswerAutosave = {
  /**
   * Draft an answer and store it to the loaded entity. While a write of the question runs, one more write is made once it settles, whatever the number of stages meanwhile; it stores the draft as it is then, to the entity of the last stage, unless the user changed the draft since the last stage while that entity is still loaded.
   * @param questionId - The question's id.
   * @param answer - The whole answer to draft and store, or `null` to delete the stored answer.
   */
  stage(questionId: Id, answer: LocalizedAnswer | null): void;
  /**
   * Store a question's draft again, as the user asks after a write was refused because the entity changed elsewhere. Does nothing while the autosave covers no draft of the question; while a write of it runs, one more write is made once it settles.
   * @param questionId - The question's id.
   */
  saveAgain(questionId: Id): void;
  /**
   * Where the autosave of a question stands.
   * @param questionId - The question's id.
   */
  status(questionId: Id): AutosaveState;
  /**
   * The answer last staged for a question, `null` for a staged deletion, until a stored write leaves no draft of it.
   * @param questionId - The question's id.
   */
  lastStaged(questionId: Id): LocalizedAnswer | null | undefined;
  /**
   * Whether the autosave covers a question's draft: the question is drafted and its draft is exactly the answer last staged, which the autosave is storing or failed to store. A page leaves such a draft out of its question about unsaved changes. Any other change to the answer makes the draft differ, and it is then an ordinary unsaved change.
   * @param questionId - The question's id.
   */
  handles(questionId: Id): boolean;
  /**
   * The ids of the questions whose drafts the autosave covers, as `handles` decides. A page keeps exactly these through its Cancel and a confirmed leave.
   */
  readonly keptIds: Array<Id>;
};

/**
 * Create the autosave of a page over the answer store of the loaded entity. It holds no timer: the input that reports the text decides when to stage it.
 *
 * Each write of a question is made to the entity loaded when the question was last staged, or when `saveAgain` was asked: one more write made after a running one ends goes to that entity even if the user left it, or loaded another, meanwhile.
 *
 * A failed write keeps the draft, in the browser too, and is logged with the question's id and the kind of failure, never the text; the next stage of the question, or the page's Save, stores it. A draft the user changed after its last stage, by a deletion or another answer, while its entity is still loaded is not written by the one more write: it is an ordinary unsaved change, stored by the page's Save. A write refused because the entity changed elsewhere keeps the draft too and is not repeated on its own, even for stages made while it ran: it is stored by `saveAgain`, the next stage or the page's Save.
 * @param userData - The answer store.
 * @param onFailed - Called after a write of a question that was not stored, with whether the database refused it because answers are locked. Not called for a write refused because the entity changed elsewhere.
 * @returns The autosave.
 */
export function createAnswerAutosave({
  userData,
  onFailed
}: {
  userData: Pick<EntityUserDataState, 'setAnswer' | 'answerSaver' | 'current' | 'unsavedQuestionIds'>;
  onFailed?: (questionId: Id, details: { refusedByLock: boolean }) => void;
}): AnswerAutosave {
  const states = $state<Record<Id, AutosaveState>>({});
  const staged = $state<Record<Id, LocalizedAnswer | null>>({});
  const running = new Set<Id>();
  const again = new Set<Id>();
  /** The saver each question's writes are made through, bound to the entity loaded when it was last staged or saved again. */
  const targets = new Map<Id, (questionIds: ReadonlyArray<Id>) => Promise<SaveAnswersResult>>();
  /** The entity each question's writes are made to, as `entityKey` names it. */
  const targetEntities = new Map<Id, string | undefined>();

  function handles(questionId: Id): boolean {
    const last = staged[questionId];
    if (last === undefined) return false;
    if (!userData.unsavedQuestionIds.includes(questionId)) return false;
    return JSON.stringify(userData.current?.entity.answers?.[questionId]) === JSON.stringify(last);
  }

  /**
   * Whether the user changed a question's draft after its last stage, a deletion or another answer, while the entity its writes are made to is still loaded. The one more write is then not made: the draft is an ordinary unsaved change, stored by the page's Save.
   */
  function replacedSinceStaged(questionId: Id): boolean {
    const loaded = entityKey();
    return loaded !== undefined && loaded === targetEntities.get(questionId) && !handles(questionId);
  }

  /** Name the loaded entity by its type and id, `undefined` while none is loaded. */
  function entityKey(): string | undefined {
    const entity = userData.current?.entity;
    return entity ? `${entity.type}:${entity.id}` : undefined;
  }

  /** Whether the last failed write of each question was refused because answers are locked. */
  const refusedByLock = new Map<Id, boolean>();

  /** Store a question's draft once, and say how the write ended. */
  async function attempt(questionId: Id): Promise<'saved' | 'failed' | 'changed'> {
    refusedByLock.set(questionId, false);
    try {
      const save = targets.get(questionId) ?? userData.answerSaver();
      const result = await save([questionId]);
      if (result.type === 'success') return 'saved';
      if (result.type === 'changed') return 'changed';
      log.error(`Autosave of question ${questionId} failed: the write was not verified`);
    } catch (e) {
      refusedByLock.set(questionId, e instanceof AnswersLockedError);
      log.error(`Autosave of question ${questionId} failed: ${e instanceof Error ? e.name : 'unknown error'}`);
    }
    return 'failed';
  }

  /** Make a question's writes to the loaded entity. */
  function bindTarget(questionId: Id): void {
    targets.set(questionId, userData.answerSaver());
    targetEntities.set(questionId, entityKey());
  }

  async function write(questionId: Id): Promise<void> {
    running.add(questionId);
    let outcome: 'saved' | 'failed' | 'changed';
    do {
      again.delete(questionId);
      states[questionId] = 'saving';
      outcome = await attempt(questionId);
    } while (outcome !== 'changed' && again.has(questionId) && !replacedSinceStaged(questionId));
    again.delete(questionId);
    running.delete(questionId);
    states[questionId] = outcome;
    if (outcome === 'failed') onFailed?.(questionId, { refusedByLock: refusedByLock.get(questionId) ?? false });
    if (outcome === 'saved' && !userData.unsavedQuestionIds.includes(questionId)) delete staged[questionId];
  }

  return {
    stage(questionId, answer) {
      userData.setAnswer(questionId, answer);
      bindTarget(questionId);
      staged[questionId] = JSON.parse(JSON.stringify(answer));
      if (running.has(questionId)) again.add(questionId);
      else write(questionId);
    },
    saveAgain(questionId) {
      if (!handles(questionId)) return;
      bindTarget(questionId);
      if (running.has(questionId)) again.add(questionId);
      else write(questionId);
    },
    status(questionId) {
      return states[questionId] ?? 'idle';
    },
    lastStaged(questionId) {
      return staged[questionId];
    },
    handles,
    get keptIds() {
      return Object.keys(staged).filter(handles);
    }
  };
}
