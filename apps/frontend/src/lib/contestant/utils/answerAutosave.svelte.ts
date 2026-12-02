import { log } from '@openvaa/app-shared';
import type { LocalizedAnswer } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { EntityUserDataState } from '#lib/contexts/contestant/entityUserDataState.type.ts';

/**
 * Where the autosave of one question stands: nothing staged yet, a write running, the last write stored, or the last write not stored.
 */
export type AutosaveState = 'idle' | 'saving' | 'saved' | 'failed';

/**
 * The autosave of a page: answers staged through it are drafted and stored one question at a time, each with a status.
 */
export type AnswerAutosave = {
  /**
   * Draft an answer and store it. While a write of the question runs, one more write is made once it settles, whatever the number of stages meanwhile; it stores the draft as it is then.
   * @param questionId - The question's id.
   * @param answer - The whole answer to draft and store.
   */
  stage(questionId: Id, answer: LocalizedAnswer): void;
  /**
   * Where the autosave of a question stands.
   * @param questionId - The question's id.
   */
  status(questionId: Id): AutosaveState;
  /**
   * The answer last staged for a question, until a stored write leaves no draft of it.
   * @param questionId - The question's id.
   */
  lastStaged(questionId: Id): LocalizedAnswer | undefined;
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
 * A failed write keeps the draft, in the browser too, and is logged with the question's id and the kind of failure, never the text; the next stage of the question, or the page's Save, stores it.
 * @param userData - The answer store.
 * @returns The autosave.
 */
export function createAnswerAutosave({
  userData
}: {
  userData: Pick<EntityUserDataState, 'setAnswer' | 'saveAnswers' | 'current' | 'unsavedQuestionIds'>;
}): AnswerAutosave {
  const states = $state<Record<Id, AutosaveState>>({});
  const staged = $state<Record<Id, LocalizedAnswer>>({});
  const running = new Set<Id>();
  const again = new Set<Id>();

  function handles(questionId: Id): boolean {
    const last = staged[questionId];
    if (last === undefined) return false;
    if (!userData.unsavedQuestionIds.includes(questionId)) return false;
    return JSON.stringify(userData.current?.entity.answers?.[questionId]) === JSON.stringify(last);
  }

  /** Store a question's draft once, and say whether it was stored. */
  async function attempt(questionId: Id): Promise<boolean> {
    try {
      const result = await userData.saveAnswers([questionId]);
      if (result.type === 'success') return true;
      log.error(`Autosave of question ${questionId} failed: the write was not verified`);
    } catch (e) {
      log.error(`Autosave of question ${questionId} failed: ${e instanceof Error ? e.name : 'unknown error'}`);
    }
    return false;
  }

  async function write(questionId: Id): Promise<void> {
    running.add(questionId);
    let stored: boolean;
    do {
      again.delete(questionId);
      states[questionId] = 'saving';
      stored = await attempt(questionId);
    } while (again.has(questionId));
    running.delete(questionId);
    states[questionId] = stored ? 'saved' : 'failed';
    if (stored && !userData.unsavedQuestionIds.includes(questionId)) delete staged[questionId];
  }

  return {
    stage(questionId, answer) {
      userData.setAnswer(questionId, answer);
      staged[questionId] = JSON.parse(JSON.stringify(answer));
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
