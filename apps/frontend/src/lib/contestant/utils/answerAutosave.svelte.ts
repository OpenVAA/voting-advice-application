import { getCustomData, isMultiChoiceCountValid, log } from '@openvaa/app-shared';
import { isEmptyValue, isMultipleChoiceCategoricalQuestion, isPreferenceOrderQuestion } from '@openvaa/data';
import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
import type { LocalizedAnswer } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { EntityUserDataState, SaveAnswersResult } from '#lib/contexts/contestant/entityUserDataState.type.ts';

/**
 * Where the autosave of one question stands: nothing staged yet, a write running, the last write stored, the last write not stored, the last write refused because the entity changed elsewhere since it was read, or the last write refused because the answer is outside a limit of the question. After `'changed'` the text is kept and the entity holds the data read again; one `saveAgain` stores the text. After `'answerOutsideLimit'` the answer is kept too, but only a corrected one can be stored.
 */
export type AutosaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'changed' | 'answerOutsideLimit';

/** How a write of a question ended. */
type WriteOutcome = Exclude<AutosaveState, 'idle' | 'saving'>;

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
   * Whether the autosave covers a question's draft: the question is drafted and its draft is exactly the answer last staged, which the autosave is storing or failed to store. A page leaves such a draft out of its question about unsaved changes. Any other change to the answer makes the draft differ, and it is then an ordinary unsaved change.
   * @param questionId - The question's id.
   */
  covers(questionId: Id): boolean;
  /**
   * The ids of the questions whose drafts the autosave covers, as `covers` decides. A page keeps exactly these through its Cancel and a confirmed leave.
   */
  readonly coveredIds: Array<Id>;
  /**
   * Whether anything is unsaved that the autosave does not cover: a staged property, or a drafted answer other than what it is storing.
   */
  readonly hasOtherUnsaved: boolean;
};

/** The members of the answer store the autosave reads and writes through. */
type AutosaveAnswerStore = Pick<
  EntityUserDataState,
  'setAnswer' | 'answerSaver' | 'current' | 'unsavedProperties' | 'unsavedQuestionIds'
>;

/** The members of the answer store the stager reads and writes through. */
type StagerAnswerStore = Pick<EntityUserDataState, 'current' | 'savedEntityData' | 'resetAnswer'>;

/**
 * Create the autosave of a page over the answer store of the loaded entity. It holds no timer: the input that reports the text decides when to stage it.
 *
 * Each write of a question is made to the entity loaded when the question was last staged, or when `saveAgain` was asked: one more write made after a running one ends goes to that entity even if the user left it, or loaded another, meanwhile.
 *
 * A failed write keeps the draft, in the browser too, and is logged with the question's id and the kind of failure, never the text. A draft the user changed after its last stage, by a deletion or another answer, while its entity is still loaded is not written by the one more write: it is an ordinary unsaved change. A write refused because the entity changed elsewhere keeps the draft too and is not repeated on its own, even for stages made while it ran. A write refused because the answer is outside a limit of the question keeps the draft and is not repeated on its own either, but an answer staged while it ran is written, since it can be the corrected one. A failed or refused draft is stored by `saveAgain` (the status line's button), by the next stage of the question, or by the profile's Save.
 * @param userData - The answer store.
 * @param onFailed - Called after a write of a question that was not stored, with whether the database refused it because answers are locked. Not called for a write refused because the entity changed elsewhere or the answer is outside a limit.
 * @param onSaved - Called once after each write of a question that was stored, including each further write made because the question was staged while one ran.
 * @returns The autosave.
 */
export function createAnswerAutosave({
  userData,
  onFailed,
  onSaved
}: {
  userData: AutosaveAnswerStore;
  onFailed?: (questionId: Id, details: { refusedByLock: boolean }) => void;
  onSaved?: (questionId: Id) => void;
}): AnswerAutosave {
  const states = $state<Record<Id, AutosaveState>>({});
  const staged = $state<Record<Id, LocalizedAnswer | null>>({});
  const running = new Set<Id>();
  const again = new Set<Id>();
  /** The saver each question's writes are made through, bound to the entity loaded when it was last staged or saved again. */
  const targets = new Map<Id, (questionIds: ReadonlyArray<Id>) => Promise<SaveAnswersResult>>();
  /** The entity each question's writes are made to, as `entityKey` names it. */
  const targetEntities = new Map<Id, string | undefined>();

  function covers(questionId: Id): boolean {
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
    return loaded !== undefined && loaded === targetEntities.get(questionId) && !covers(questionId);
  }

  /** Name the loaded entity by its type and id, `undefined` while none is loaded. */
  function entityKey(): string | undefined {
    const entity = userData.current?.entity;
    return entity ? `${entity.type}:${entity.id}` : undefined;
  }

  /** Whether the last failed write of each question was refused because answers are locked. */
  const refusedByLock = new Map<Id, boolean>();

  /** Store a question's draft once, and say how the write ended. */
  async function attempt(questionId: Id): Promise<WriteOutcome> {
    refusedByLock.set(questionId, false);
    try {
      const save = targets.get(questionId);
      // A write goes only to the entity its text was staged on, never to whichever entity is loaded now.
      if (!save) throw new Error(`Autosave of question ${questionId} has no entity bound to it`);
      const result = await save([questionId]);
      if (result.type === 'success') return 'saved';
      if (result.type === 'changed' || result.type === 'answerOutsideLimit') return result.type;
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
    let outcome: WriteOutcome;
    do {
      again.delete(questionId);
      states[questionId] = 'saving';
      outcome = await attempt(questionId);
      if (outcome === 'saved') onSaved?.(questionId);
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
      if (!covers(questionId)) return;
      bindTarget(questionId);
      if (running.has(questionId)) again.add(questionId);
      else write(questionId);
    },
    status(questionId) {
      return states[questionId] ?? 'idle';
    },
    covers,
    get coveredIds() {
      return Object.keys(staged).filter(covers);
    },
    get hasOtherUnsaved() {
      return userData.unsavedProperties.length > 0 || userData.unsavedQuestionIds.some((id) => !covers(id));
    }
  };
}

/**
 * What a page holds back from the autosave of its opinion answers: open answers written before an answer was chosen or kept from a deleted ranking, multiple-choice selections outside their limits, and rankings their bounds do not accept.
 */
export type OpinionAnswerStager = {
  /**
   * Store an answer chosen in a question's input, with the open answer held for the question. A multiple-choice selection outside its limits, or a non-empty ranking its bounds do not accept, is not stored but remembered, until one inside them is chosen or `drop` is called. An emptied ranking deletes the stored answer, or one whose write the autosave covers, and its open answer is held where the question takes one; with neither, its draft is dropped.
   * @param question - The question answered.
   * @param value - The chosen value.
   * @returns Whether the answer was staged to the autosave.
   */
  stageValue(question: AnyQuestionVariant, value: unknown): boolean;
  /**
   * Store an open answer as it is typed while its question has a stored answer, or hold it while the question has none. An empty open answer drops the one held for the question.
   * @param questionId - The question the open answer is written for.
   * @param info - The open answer.
   */
  stageInfo(questionId: Id, info: LocalizedString | string): void;
  /**
   * The open answer held for a question, if any.
   * @param questionId - The question's id.
   */
  heldInfo(questionId: Id): LocalizedString | string | undefined;
  /**
   * Whether something is held unstored: an open answer, or a selection or ranking outside its limits.
   * @param questionId - The question to ask about; any question when omitted.
   */
  holds(questionId?: Id): boolean;
  /**
   * Drop everything held, as when the user confirms leaving or cancels.
   */
  drop(): void;
};

/**
 * Create the stager of a page's opinion answers over its autosave. An open answer written before an answer is chosen is held and stored with the answer once one is: nothing ever stores an open answer with no answer. A multiple-choice selection outside its limits, or a ranking its bounds do not accept, is not stored. A complete ranking is stored at once, as any other answer; an emptied one deletes the stored answer at once and the question counts as unanswered again. A page asks before leaving while `holds` says so.
 * @param autosave - The autosave the answers are stored through.
 * @param userData - The answer store the autosave writes to, read for each question's current and stored answer.
 * @returns The stager.
 */
export function createOpinionAnswerStager(
  autosave: Pick<AnswerAutosave, 'stage' | 'covers'>,
  userData: StagerAnswerStore
): OpinionAnswerStager {
  /** The open answers written before an answer was chosen, by question id. Replaced whole on every change, so a held text is handed on as it was given, never as a state proxy. */
  let held = $state.raw<Record<Id, LocalizedString | string>>({});
  /** The questions whose multiple-choice selection is outside its limits, or whose ranking its bounds do not accept, by question id. */
  let outOfRange = $state.raw<Record<Id, true>>({});

  /** A copy of `record` without `key`. */
  function without<TValue>(record: Record<Id, TValue>, key: Id): Record<Id, TValue> {
    const { [key]: _dropped, ...rest } = record;
    return rest;
  }

  return {
    stageValue(question, value) {
      if (isPreferenceOrderQuestion(question) && Array.isArray(value) && value.length === 0) {
        if (outOfRange[question.id]) outOfRange = without(outOfRange, question.id);
        const stored =
          !isEmptyValue(userData.savedEntityData?.answers?.[question.id]?.value) || autosave.covers(question.id);
        if (!stored) {
          userData.resetAnswer(question.id);
          return false;
        }
        const info = userData.current?.entity.answers?.[question.id]?.info ?? held[question.id];
        if (getCustomData(question).allowOpen && !isEmptyValue(info))
          held = { ...held, [question.id]: info as LocalizedString | string };
        autosave.stage(question.id, null);
        return true;
      }
      if (
        (isMultipleChoiceCategoricalQuestion(question) || isPreferenceOrderQuestion(question)) &&
        Array.isArray(value) &&
        !isMultiChoiceCountValid(question, value.length)
      ) {
        outOfRange = { ...outOfRange, [question.id]: true };
        return false;
      }
      if (outOfRange[question.id]) outOfRange = without(outOfRange, question.id);
      const answer = { ...userData.current?.entity.answers?.[question.id], value } as LocalizedAnswer;
      const info = held[question.id];
      if (info != null) {
        answer.info = info as LocalizedString;
        held = without(held, question.id);
      }
      autosave.stage(question.id, answer);
      return true;
    },
    stageInfo(questionId, info) {
      const current = userData.current?.entity.answers?.[questionId];
      if (isEmptyValue(current?.value)) {
        held = isEmptyValue(info) ? without(held, questionId) : { ...held, [questionId]: info };
        return;
      }
      autosave.stage(questionId, { ...current, info: info as LocalizedString } as LocalizedAnswer);
    },
    heldInfo(questionId) {
      return held[questionId];
    },
    holds(questionId) {
      if (questionId === undefined) return Object.keys(held).length > 0 || Object.keys(outOfRange).length > 0;
      return held[questionId] != null || !!outOfRange[questionId];
    },
    drop() {
      held = {};
      outOfRange = {};
    }
  };
}
