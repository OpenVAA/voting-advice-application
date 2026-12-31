import { ENTITY_TYPE } from '@openvaa/data';
import { DISTANCE_METRIC, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { answerState } from '../../../../apps/frontend/src/lib/contexts/voter/answerState.svelte';
import { bookmarkState } from '../../../../apps/frontend/src/lib/contexts/voter/bookmarkState.svelte';
import { pinnedQuestionState } from '../../../../apps/frontend/src/lib/contexts/voter/pinnedQuestionState.svelte';
import { questionWeightState } from '../../../../apps/frontend/src/lib/contexts/voter/questionWeightState.svelte';
import { QUESTION_SETS } from '../../048-answer-table-test-bed/src/data';
import { nominations as all } from '../../054-moving-results-list/src/candidates';
import { KNOBS } from './knobs';
import type { CandidateNomination } from '@openvaa/data';
import type { Match } from '@openvaa/matching';
import type { PersistedState } from '#lib/contexts/utils/persistedState.svelte.ts';

const PREFIX = 'openvaa-rotating-scores-test-bed-1-';
export const MINIMUM_ANSWERS = 5;

/** A stored state that also works where the page may not store anything. */
function stored<T>(key: string, initial: T): PersistedState<T> & { reset: () => void } {
  let value = $state.raw<T>(read() ?? initial);
  function read(): T | undefined {
    try {
      const text = localStorage.getItem(PREFIX + key);
      return text ? JSON.parse(text) : undefined;
    } catch {
      return undefined;
    }
  }
  function set(next: T): void {
    value = next;
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(next));
    } catch {
      // Without storage the test bed starts over at each visit.
    }
  }
  return {
    get current() {
      return value;
    },
    set,
    update: (fn) => set(fn(value)),
    clear: () => set(initial),
    reset: () => set(initial)
  };
}

const START = { l0: '4', l1: '2', l3: '4', l5: '5', l6: '2', l8: '3', l10: '4', l12: '5', l15: '4', l17: '2', l18: '4', o0: false, o1: '3' };
const DEFAULTS = Object.fromEntries(KNOBS.flatMap((g) => g.knobs.map((k) => [k.id, k.options[0][0]])));
const saved = ['c0', 'c7', 'c3'].map((entityId) => ({ entityType: ENTITY_TYPE.Candidate, entityId, electionId: 'e', constituencyId: 'k' }));

const stores = {
  answers: stored('answers', Object.fromEntries(Object.entries(START).map(([id, value]) => [id, { value }])) as never),
  weights: stored('weights', {}),
  pins: stored('pins', [] as Array<string>),
  bookmarks: stored('bookmarks', saved as never)
};
const track = () => {};

export const questions = QUESTION_SETS.most;
export const answers = answerState({ track, store: stores.answers });
export const questionWeights = questionWeightState({
  track,
  store: stores.weights,
  options: () => [
    { weight: 0.5, label: 'Less' },
    { weight: 1, label: 'Normal' },
    { weight: 2, label: 'More' }
  ] as never
});
export const pinnedQuestions = pinnedQuestionState({ track, store: stores.pins, isEnabled: () => true });
export const bookmarks = bookmarkState({ track, store: stores.bookmarks, isEnabled: () => true });

const algorithm = new MatchingAlgorithm({
  distanceMetric: DISTANCE_METRIC.Manhattan,
  missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
});

class Bed {
  #knobs = stored<Record<string, string>>('knobs', {});
  /** The chosen options, each checked against those on offer. */
  knobs = $derived(
    Object.fromEntries(
      KNOBS.flatMap((g) => g.knobs).map(({ id, options }) => {
        const value = this.#knobs.current[id];
        return [id, options.some(([v]) => v === value) ? value : DEFAULTS[id]];
      })
    )
  );
  resets = $state(0);
  nominations = $derived(all.slice(0, Number(this.knobs.count)));

  answeredCount = $derived(questions.filter((q) => answers.answers[q.id]).length);
  matches = $derived.by((): Array<Match<CandidateNomination> | CandidateNomination> => {
    if (this.answeredCount < MINIMUM_ANSWERS) return this.nominations;
    return algorithm.match({
      questions: questions as never,
      reference: { answers: answers.answers } as never,
      targets: this.nominations as never,
      options: { questionGroups: [...new Set(questions.map((q) => q.category))] as never, questionWeights: { ...questionWeights.weights } }
    }) as never;
  });

  choose(id: string, value: string): void {
    this.#knobs.set({ ...this.knobs, [id]: value });
  }
  reset(): void {
    this.#knobs.reset();
    for (const store of Object.values(stores)) store.reset();
    this.resets++;
  }
  /** The options as text to paste into a chat. */
  get summary(): string {
    return KNOBS.flatMap((g) => g.knobs.map((k) => `${k.name}: ${k.options.find(([v]) => v === this.knobs[k.id])![1]}`)).join('\n');
  }
}
export const bed = new Bed();
