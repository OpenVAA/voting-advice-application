import type { EntityUserDataState } from '#lib/contexts/contestant/entityUserDataState.type.ts';

/** The members of the answer store an autosave reads. */
export type AutosaveAnswerStore = Pick<
  EntityUserDataState,
  'setAnswer' | 'answerSaver' | 'current' | 'unsavedProperties' | 'unsavedQuestionIds'
>;

/**
 * Wrap the answer store an autosave writes through, so that each write it stores is reported. A write that is refused, not verified or throws reports nothing, and its result or error reaches the autosave unchanged.
 *
 * ```ts
 * const autosave = createAnswerAutosave({ userData: withAnswerSaveHook(userData, onSaved) });
 * ```
 * @param userData - The answer store.
 * @param onSaved - Called once after each stored write.
 * @returns A store that reads and writes through `userData`, with every reactive member read from it at each access.
 */
export function withAnswerSaveHook(userData: AutosaveAnswerStore, onSaved: () => void): AutosaveAnswerStore {
  return {
    setAnswer: (questionId, answer) => userData.setAnswer(questionId, answer),
    answerSaver: () => {
      const save = userData.answerSaver();
      return async (questionIds) => {
        const result = await save(questionIds);
        if (result.type === 'success') onSaved();
        return result;
      };
    },
    get current() {
      return userData.current;
    },
    get unsavedProperties() {
      return userData.unsavedProperties;
    },
    get unsavedQuestionIds() {
      return userData.unsavedQuestionIds;
    }
  };
}
