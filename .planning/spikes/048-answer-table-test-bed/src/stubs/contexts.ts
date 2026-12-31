import { bed } from '../bed.svelte';
import { root } from '../data';
import { t } from './t';

const translate = (s: unknown) => (typeof s === 'string' ? s : ((s as Record<string, string>)?.en ?? ''));

/** Stands in for the app's component, app and voter contexts, answering from the test bed's state. */
const ctx = {
  t,
  translate,
  locale: 'en',
  locales: ['en'],
  track: () => {},
  appType: { current: 'voter' },
  getRoute: { current: () => '#' },
  dataRoot: root,
  appSettings: {
    questions: { showCategoryTags: true },
    results: { cardContents: { candidate: ['submatches'], organization: [], alliance: [] }, cardQuestions: [] }
  },
  matches: {},
  resultsPreviewElection: root.elections![0],
  resultsPreviewOpen: true,
  setResultsPreviewOpen: () => {},
  getMatchAnswerCount: () => bed.answeredCount,
  getMatches: () => bed.matches,
  get resultsPreview() {
    return { entityType: 'candidate', numResults: Number(bed.knobs.count), contents: ['score'], minimumAnswers: 5, initiallyOpen: true };
  }
};
export const getComponentContext = () => ctx;
export const getAppContext = () => ctx;
export const getVoterContext = () => ctx;
