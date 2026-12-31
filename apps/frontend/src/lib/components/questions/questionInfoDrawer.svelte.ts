import { unroutedDrawer } from '#lib/components/modal/drawerHost/index.ts';
import QuestionExtendedInfo from './QuestionExtendedInfo.svelte';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { QuestionExtendedInfoProps } from './QuestionExtendedInfo.type';

/**
 * Prepares the drawer of a question's extended info. In an open drawer, such as an entity's opinions, the info opens over it. It closes when the question changes, on navigation and with the calling component. Call it once, at component init.
 *
 * @param getQuestion - Returns the question. The content renders from the last defined one, because the host keeps rendering through its close animation when the caller's property may no longer have a value (see spike 034).
 * @param callbacks - Mostly for tracking: `onOpen` is called when the drawer is opened, the others with the localised title of the info section.
 * @returns The function that opens the drawer.
 */
export function questionInfoDrawer(
  getQuestion: () => AnyQuestionVariant,
  {
    onOpen,
    onSectionCollapse,
    onSectionExpand
  }: Pick<QuestionExtendedInfoProps, 'onSectionCollapse' | 'onSectionExpand'> & { onOpen?: () => void } = {}
): () => void {
  const drawer = unroutedDrawer('question-info');

  let shown = $state.raw(getQuestion());
  $effect.pre(() => {
    const question = getQuestion();
    if (question) shown = question;
  });

  // The caller may stay mounted from one question to the next, so its end alone does not close the drawer in time.
  $effect(() => {
    void getQuestion()?.id;
    return () => drawer.close();
  });

  return () => {
    drawer.open({
      over: true,
      title: () => shown.text,
      component: QuestionExtendedInfo,
      props: () => ({
        question: shown,
        title: shown.text,
        onSectionCollapse,
        onSectionExpand,
        class: 'p-lg',
        // On the content rather than as the payload's `testId`: the host's dialog is in the page also while it is closed.
        'data-testid': 'voter-questions-popup-info-modal'
      })
    });
    onOpen?.();
  };
}
