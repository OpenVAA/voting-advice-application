import { root } from '../../../048-answer-table-test-bed/src/data';
import { answers, bed, bookmarks, MINIMUM_ANSWERS, pinnedQuestions, questions, questionWeights } from '../bed.svelte';
import { column } from '../column.svelte';
import { t } from './t';
import { page } from '../page.svelte';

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
  selectedConstituencies: root.constituencies,
  getOpinionQuestions: () => questions,
  getMatchAnswerCount: () => bed.answeredCount,
  getMatches: () => bed.matches,
  get matches() {
    return { e: { candidate: bed.matches } };
  },
  get appSettings() {
    const slim = page.view === 'results' && column.isOpen && bed.knobs.cards !== 'full';
    return {
      questions: { showCategoryTags: true, interactiveInfo: { enabled: false } },
      matching: { minimumAnswers: MINIMUM_ANSWERS },
      entityDetails: {
        contents: { candidate: ['info', 'opinions'], organization: ['info'] },
        showMissingAnswers: { candidate: true, organization: true },
        showMissingElectionSymbol: { candidate: false, organization: false }
      },
      results: { cardContents: { candidate: slim ? [] : ['submatches'], organization: [], alliance: [] }, sections: ['candidate'], cardQuestions: [] }
    };
  },
  voterTools: {
    editInEntityDetails: true,
    editInComparison: true,
    pinning: true,
    bookmarks: true,
    /** The list itself shows the results while it stands beside the answers. */
    get resultsPreview() {
      return !(page.view === 'results' && column.hasRoom);
    }
  },
  resultsPreviewElection: root.elections![0],
  resultsPreviewOpen: true,
  setResultsPreviewOpen: () => {},
  resultsPreview: { entityType: 'candidate', numResults: 5, contents: ['score'], minimumAnswers: MINIMUM_ANSWERS, initiallyOpen: true }
};
export const getComponentContext = () => ctx;
export const getAppContext = () => ctx;
export const getVoterContext = () => ctx;
