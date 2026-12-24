import type { HTMLOlAttributes } from 'svelte/elements';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

export type IntroStepsProps = HTMLOlAttributes & {
  /**
   * The project's nomination counts, which decide the elections on offer and so the selection steps listed. Without them every election counts as on offer.
   */
  nominationCounts?: Array<NominationCount>;
};
