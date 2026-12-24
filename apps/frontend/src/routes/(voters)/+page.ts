/**
 * The voter front page's loader: the nomination counts for `IntroSteps`, read while `frontPage.showSteps` is on (see `introStepsCounts`).
 */

import { introStepsCounts } from '#lib/dynamic-components/introSteps/introStepsCounts.ts';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

export function load({ fetch, parent }): Promise<{ nominationCounts?: Array<NominationCount> }> {
  return introStepsCounts({ fetch, parent, showSteps: (s) => s.frontPage.showSteps });
}
