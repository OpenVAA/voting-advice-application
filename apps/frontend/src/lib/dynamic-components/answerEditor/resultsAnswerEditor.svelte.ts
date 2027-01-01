import { unroutedDrawer } from '#lib/components/modal/drawerHost/index.ts';
import { getVoterContext } from '#lib/contexts/voter/index.ts';
import { prefersReducedMotion } from '#lib/utils/motion.ts';
import AnswerEditor from './AnswerEditor.svelte';
import type { DrawerShape } from '#lib/components/modal/drawerHost/index.ts';

/** The id of the list of the results page, which the answer editor brings into view behind it. */
export const RESULTS_LIST_ID = 'results-list';

/** Opens the answer editor for the election and the entity type of the results in view. */
export type ResultsAnswerEditor = {
  /** Whether there are results in view whose answers can be edited. */
  readonly isAvailable: boolean;
  open: () => void;
};

/**
 * Prepares the drawer in which the voter edits their answers over the results page. Call it once, at component init.
 *
 * The drawer is not in the URL. On a wide screen it is a column at the start of the page, and an entity opened from the list beside it takes its place. When it becomes small enough for the page behind it to be read, the list of the results is brought into view.
 *
 * ### Tracking events
 *
 * - `answerEditor_open`: with the election, the entity type and the number of answers
 */
export function resultsAnswerEditor(): ResultsAnswerEditor {
  const voterCtx = getVoterContext();
  const { answers, t, track } = voterCtx;
  const drawer = unroutedDrawer('answers');

  let shape = $state.raw<DrawerShape>({});

  const scope = $derived.by(() => {
    if (!voterCtx.voterTools.editInResults) return undefined;
    const electionId = voterCtx.currentResultsElection?.id;
    const entityType = voterCtx.currentResultsEntityType;
    return electionId && entityType ? { electionId, entityType } : undefined;
  });

  /** Brings the best matches into view, unless the voter is already further down the list. */
  function showResults(): void {
    const list = document.getElementById(RESULTS_LIST_ID);
    if (list && list.getBoundingClientRect().top > 0)
      list.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function setShape(next: DrawerShape): void {
    if (next.size === 'content' && shape.size !== 'content') showResults();
    shape = next;
  }

  return {
    get isAvailable() {
      return !!scope;
    },
    open() {
      if (!scope) return;
      const opened = scope;
      track('answerEditor_open', { ...opened, numAnswers: Object.keys(answers.answers).length });
      shape = {};
      drawer.open({
        title: () => t('questions.editing.title'),
        component: AnswerEditor,
        props: () => ({ ...opened, shape, onShape: setShape, onClose: drawer.close }),
        side: 'start',
        hasHeader: true,
        shape: () => shape,
        onDismiss: drawer.close,
        testId: 'answer-editor-drawer'
      });
    }
  };
}
