import { DISTANCE_METRIC, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { nominations, partyColor, QUESTION_SETS } from './data';
import { KNOBS } from './knobs';
import type { AnyQuestionVariant, CandidateNomination } from '@openvaa/data';
import type { Match } from '@openvaa/matching';

export const WEIGHTS = [
  { weight: 0.5, label: 'Less' },
  { weight: 1, label: 'Normal' },
  { weight: 2, label: 'More' }
];
/** Dark enough for white text and told apart by lightness as well as hue. */
const ORDER_COLORS = ['#0b57d0', '#b3261e', '#146c2e', '#6b1fa0', '#8a4b00', '#005b68'];
const DEFAULTS = Object.fromEntries(KNOBS.flatMap((g) => g.knobs.map((k) => [k.id, k.options[0][0]])));
const START = {
  l0: '4',
  l1: '2',
  l3: '4',
  l5: '5',
  l6: '2',
  l8: '3',
  l10: '4',
  l12: '5',
  l15: '4',
  l17: '2',
  l18: '4',
  o0: false,
  o1: '3'
};
const KEY = 'openvaa-answer-test-bed-2';

type Stored = {
  knobs: Record<string, string>;
  answers: Record<string, { value: unknown }>;
  weights: Record<string, number>;
  saved: Array<string>;
  pins: Array<string>;
  info: boolean;
  defaults: number;
};
/** Raised when the defaults change, so that an earlier visit starts with the new ones once. */
const DEFAULTS_VERSION = 5;
function load(): Partial<Stored> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}
const algorithm = new MatchingAlgorithm({
  distanceMetric: DISTANCE_METRIC.Manhattan,
  missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
});
const startAnswers = () => Object.fromEntries(Object.entries(START).map(([id, value]) => [id, { value }]));

class Bed {
  knobs = $state<Record<string, string>>({ ...DEFAULTS });
  answers = $state<Record<string, { value: unknown }>>(startAnswers());
  weights = $state<Record<string, number>>({});
  saved = $state<Array<string>>(['c0', 'c7', 'c3']);
  pins = $state<Array<string>>([]);
  /** Whether the comparison shows the info questions too. */
  info = $state(false);
  /** The questions with a selection that is not yet an answer, such as an unfinished ranking. */
  partial = $state<Record<string, boolean>>({});
  /** Counts cleared answers by question, so that an input holding its own selection starts over. */
  cleared = $state<Record<string, number>>({});
  /** The categories folded in the answer table, by id. */
  folded = $state<Record<string, boolean>>({});
  /** The questions whose comments are shown in the comparison, by id. */
  comments = $state<Record<string, boolean>>({});
  resets = $state(0);

  questions = $derived(QUESTION_SETS[this.knobs.set]);
  answeredCount = $derived(this.questions.filter((q) => this.answers[q.id]).length);
  matches = $derived.by((): Array<Match<CandidateNomination> | CandidateNomination> => {
    if (this.answeredCount < 5) return nominations;
    return algorithm.match({
      questions: this.questions as never,
      reference: { answers: $state.snapshot(this.answers) } as never,
      targets: nominations as never,
      options: {
        questionGroups: [...new Set(this.questions.map((q) => q.category))] as never,
        questionWeights: { ...this.weights }
      }
    }) as never;
  });

  constructor() {
    const s = load();
    if (s.defaults === DEFAULTS_VERSION)
      for (const { id, options } of KNOBS.flatMap((g) => g.knobs))
        if (options.some(([v]) => v === s.knobs?.[id])) this.knobs[id] = s.knobs![id];
    if (s.answers) this.answers = s.answers;
    if (s.weights) this.weights = s.weights;
    if (s.saved) this.saved = s.saved;
    if (s.pins) this.pins = s.pins;
    if (s.info) this.info = s.info;
    $effect.root(() => {
      $effect(() => {
        const { knobs, answers, weights, saved, pins, info } = this;
        const text = JSON.stringify({ knobs, answers, weights, saved, pins, info, defaults: DEFAULTS_VERSION });
        try {
          localStorage.setItem(KEY, text);
        } catch {
          // Without storage the test bed starts over at each visit.
        }
      });
    });
  }

  answer(question: AnyQuestionVariant, value: unknown) {
    // The choice is painted first and the results follow in the next frame.
    requestAnimationFrame(() => setTimeout(() => (this.answers[question.id] = { value })));
  }
  /** Takes what an input reports: a selection outside its limits is no answer yet. */
  take(question: AnyQuestionVariant, value: unknown, valid: boolean) {
    const chosen = !Array.isArray(value) || value.length > 0;
    this.partial[question.id] = chosen && !valid;
    if (chosen && valid) this.answer(question, value);
    else this.clear(question, false);
  }
  clear(question: AnyQuestionVariant, restart = true) {
    if (restart) delete this.partial[question.id];
    delete this.answers[question.id];
    delete this.weights[question.id];
    if (restart) this.cleared[question.id] = (this.cleared[question.id] ?? 0) + 1;
  }
  weight(id: string) {
    return this.weights[id] ?? 1;
  }
  setWeight(id: string, weight: number) {
    this.weights[id] = weight;
  }
  toggle(list: 'saved' | 'pins', id: string) {
    this[list] = this[list].includes(id) ? this[list].filter((x) => x !== id) : [...this[list], id];
  }
  reset() {
    this.knobs = { ...DEFAULTS };
    this.answers = startAnswers();
    this.weights = {};
    this.saved = ['c0', 'c7', 'c3'];
    this.pins = [];
    this.info = false;
    this.partial = {};
    this.folded = {};
    this.comments = {};
    this.resets++;
  }
  /** The knobs as text to paste into a chat. */
  get summary() {
    return KNOBS.flatMap((g) =>
      g.knobs.map((k) => `${k.name}: ${k.options.find(([v]) => v === this.knobs[k.id])![1]}`)
    ).join('\n');
  }
  color(id: string): string | undefined {
    if (this.knobs.color === 'party') return partyColor(id);
    const i = this.saved.indexOf(id);
    return this.knobs.color === 'order' && i >= 0 ? ORDER_COLORS[i % ORDER_COLORS.length] : undefined;
  }
}
export const bed = new Bed();
