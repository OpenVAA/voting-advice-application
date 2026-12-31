import { getCustomData } from '@openvaa/app-shared';
import { getVoterContext } from '#lib/contexts/voter/index.ts';
import { getVoterFlow } from '../voterFlow.svelte';

/**
 * The question category the shown view is about, for the parts of the category intro. Call during component initialisation, and read the members where they are used.
 */
export function useCategory() {
  const voterCtx = getVoterContext();
  const flow = getVoterFlow();
  const category = $derived.by(() => {
    const id = flow.resolution?.intent.categoryId;
    return id ? voterCtx.dataRoot.getQuestionCategory(id) : undefined;
  });
  const block = $derived(category ? voterCtx.selectedQuestionBlocks.getByCategory(category) : undefined);
  const customData = $derived(category ? getCustomData(category) : undefined);
  return {
    get category() {
      return category;
    },
    /** The number of questions of the category the voter will be asked. */
    get questionCount() {
      return block?.block.length;
    },
    get customData() {
      return customData;
    }
  };
}
