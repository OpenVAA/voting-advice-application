import { DISTANCE_METRIC, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { answerState } from '../../../../apps/frontend/src/lib/contexts/voter/answerState.svelte';
import { bookmarkState } from '../../../../apps/frontend/src/lib/contexts/voter/bookmarkState.svelte';
import { pinnedQuestionState } from '../../../../apps/frontend/src/lib/contexts/voter/pinnedQuestionState.svelte';
import { questionWeightState } from '../../../../apps/frontend/src/lib/contexts/voter/questionWeightState.svelte';
import { QUESTION_SETS, root } from './data';
import { KNOBS } from './knobs';
import type { PersistedState } from '#lib/contexts/utils/persistedState.svelte.ts';

const PREFIX = 'openvaa-bookmarks-test-bed-2-';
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

const START = { l0: '4', l1: '2', l3: '4', l5: '5', l6: '2', l8: '3', l10: '4', l12: '5', l15: '4', l17: '2', l18: '4', o0: false, o1: '3', o5: ['2', '1', '4', '3'] };
const DEFAULTS = Object.fromEntries(KNOBS.map((k) => [k.id, k.options[0][0]]));

const CONSTITUENCY = { e: 'k', r: 'rk' } as const;
const save = (electionId: 'e' | 'r', ids: string) =>
  ids.split(' ').map((entityId) => ({ entityType: entityId[0] === 'c' ? 'candidate' : 'organization', entityId, electionId, constituencyId: CONSTITUENCY[electionId] }));
const SAVED: Record<string, ReturnType<typeof save>> = {
  some: [...save('e', 'c0 c7 c3 c10 p1 p2'), ...save('r', 'c4 c2 c8 p0')],
  none: [],
  one: [...save('e', 'c0'), ...save('r', 'c4')],
  many: [...save('e', 'c0 c7 c3 c10 c5 c12 c9 c14 c16 p1 p2 p0 p5'), ...save('r', 'c4 c2 c8 c12 c6 p0')]
};

const knobStore = stored<Record<string, string>>('knobs', {});
const stores = {
  answers: stored('answers', Object.fromEntries(Object.entries(START).map(([id, value]) => [id, { value }])) as never),
  weights: stored('weights', { l5: 2, l12: 2, l1: 0.5 } as Record<string, number>),
  pins: stored('pins', ['l15'] as Array<string>),
  bookmarks: stored('bookmarks', (SAVED[knobStore.current.saved] ?? SAVED.some) as never)
};
const track = () => {};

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

/** The region asks fewer questions. */
export const questionsOf = (electionId: string) => (electionId === 'r' ? QUESTION_SETS.some : QUESTION_SETS.most);

const algorithm = new MatchingAlgorithm({
  distanceMetric: DISTANCE_METRIC.Manhattan,
  missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
});

class Bed {
  /** Whether the comparison is in view, which needs more room beside a drawer. */
  comparing = $state(false);
  #knobs = knobStore;
  /** The chosen options, each checked against those on offer. */
  knobs = $derived(
    Object.fromEntries(
      KNOBS.map(({ id, options }) => {
        const value = this.#knobs.current[id];
        return [id, options.some(([v]) => v === value) ? value : DEFAULTS[id]];
      })
    )
  );
  resets = $state(0);

  matches = $derived.by(() =>
    Object.fromEntries(
      ['e', 'r'].map((electionId) => {
        const questions = questionsOf(electionId);
        const match = (targets: ReadonlyArray<{ election: { id: string } }>) => {
          const own = targets.filter(({ election }) => election.id === electionId);
          if (questions.filter((q) => answers.answers[q.id]).length < MINIMUM_ANSWERS) return own;
          return algorithm.match({
            questions,
            reference: { answers: answers.answers },
            targets: own,
            options: { questionGroups: [...new Set(questions.map((q) => q.category))], questionWeights: { ...questionWeights.weights } }
          } as never);
        };
        return [electionId, { candidate: match(root.candidateNominations!), organization: match(root.organizationNominations!) }];
      })
    )
  );

  choose(id: string, value: string): void {
    this.#knobs.set({ ...this.knobs, [id]: value });
    if (id !== 'saved') return;
    stores.bookmarks.set(SAVED[value] as never);
    this.resets++;
  }
  reset(): void {
    this.#knobs.reset();
    for (const store of Object.values(stores)) store.reset();
    stores.bookmarks.set(SAVED.some as never);
    this.resets++;
  }
  /** The options as text to paste into a chat. */
  get summary(): string {
    return KNOBS.map((k) => `${k.name}: ${k.options.find(([v]) => v === this.knobs[k.id])![1]}`).join('\n');
  }
}
export const bed = new Bed();
