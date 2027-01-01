import { answers, bed, bookmarks, MINIMUM_ANSWERS, pinnedQuestions, questionsOf, questionWeights } from '../bed.svelte';
import { root } from '../data';
import { t } from './t';

const translate = (s: unknown) => (typeof s === 'string' ? s : ((s as Record<string, string>)?.en ?? ''));

/** Stands in for the app's component, app and voter contexts, on the app's own answer, weight, pin and bookmark states. */
const ctx = {
  t,
  translate,
  locale: 'en',
  locales: ['en'],
  track: () => {},
  appType: { current: 'voter' },
  getRoute: { current: () => '#' },
  dataRoot: root,
  answers,
  bookmarks,
  pinnedQuestions,
  questionWeights,
  selectedElections: root.elections,
  selectedConstituencies: ['k', 'rk'].map((id) => root.getConstituency(id)),
  getOpinionQuestions: questionsOf,
  get matches() {
    return bed.matches;
  },
  appSettings: {
    questions: { showCategoryTags: true, interactiveInfo: { enabled: true } },
    matching: { minimumAnswers: MINIMUM_ANSWERS },
    entityDetails: {
      contents: { candidate: ['info', 'opinions'], organization: ['info', 'opinions', 'children'] },
      showMissingAnswers: { candidate: true, organization: true },
      showMissingElectionSymbol: { candidate: false, organization: false }
    },
    results: { cardContents: { candidate: ['submatches'], organization: ['submatches'], alliance: [] }, sections: ['candidate', 'organization'], cardQuestions: [] }
  },
  voterTools: { editInComparison: true, editInEntityDetails: true, pinning: true, bookmarks: true, comparison: true }
};
export const getComponentContext = () => ctx;
export const getAppContext = () => ctx;
export const getVoterContext = () => ctx;
