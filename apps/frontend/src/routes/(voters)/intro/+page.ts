/**
 * The intro page's loader: the nomination counts for `IntroSteps`, read while `intro.showSteps` is on (see `introStepsCounts`).
 */

import { introStepsCounts } from '#lib/dynamic-components/introSteps/introStepsCounts.ts';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

export function load({ fetch, parent }): Promise<{ nominationCounts?: Array<NominationCount> }> {
  return introStepsCounts({ fetch, parent, showSteps: (s) => s.intro.showSteps });
}
