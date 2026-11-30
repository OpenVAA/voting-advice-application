/**
 * Compile-time controls for the tracking vocabulary.
 *
 * This file is checked by the typecheck, not by the test run. Each call that sits under an expect-error directive must fail to compile; if one of them starts to compile, its directive becomes unused and the typecheck fails. An unused expect-error directive is therefore the failure signal. The calls that sit under no directive must compile. None of the calls is ever executed.
 */
import { describe, expect, it } from 'vitest';
import type { TrackingService } from './trackingService.type';

/**
 * The calls checked against the vocabulary. Type-checked only, never run.
 *
 * @param tracking - Any value of the consumer-facing tracking service type.
 */
function vocabularyControls(tracking: TrackingService): void {
  const { track } = tracking;

  // Calls that must not compile.

  // @ts-expect-error -- a name outside the vocabulary
  track('not_an_event');
  // @ts-expect-error -- a former template name in its expanded form
  track('results_ranked_candidate', { entityType: 'candidate', score: 50 });
  // @ts-expect-error -- the drawer events never carry the id of the entity the voter opened
  track('results_ranked_entity', { entityType: 'candidate', entityId: 'c1', score: 50 });
  // @ts-expect-error -- free text is not an attribute of the feedback events
  track('feedback_sent', { rating: 5, description: 'typed text' });
  // @ts-expect-error -- the filter names are not an attribute of filters_active
  track('filters_active', { count: 2, activeFilters: 'a,b' });
  // @ts-expect-error -- the required attributes are missing
  track('results_ranked_entity');
  // @ts-expect-error -- the pageview is counted by the server and is not in the vocabulary
  track('pageview', { params: {}, duration: 0 });
  // @ts-expect-error -- the view is built by the service's view tracker, never started at a call site
  track('view', { params: {}, duration: 0 });

  // Calls that must compile.

  track('menu_open');
  track('answer', { questionId: 'q1', value: 3 });
  track('maintenance_shown');
}

describe('tracking vocabulary controls', () => {
  it('are checked by the typecheck', () => {
    expect(typeof vocabularyControls).toBe('function');
  });
});
