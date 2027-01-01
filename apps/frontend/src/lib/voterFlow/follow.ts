import { redirect } from '@sveltejs/kit';
import { resolve } from './controller';
import { OPEN_SETTINGS, stepOf } from './readFacts';
import { VIEW_ROUTES } from './views';
import type { Route, SelectionOutcome } from '#lib/routes/index.ts';
import type { VoterFacts, VoterSettings } from './facts';
import type { AskableView, SelectionView } from './views';

/**
 * What the loads of the Voter App call: each asks the controller and leaves for another address when it says so.
 *
 * A caller hands over how its own address is written (`address`), because what an address carries beside the view, such as the selection and where to return to, is the caller's.
 */

/**
 * For the load of the views that need the selection: leaves for the step of the selection that is still the voter's to take.
 *
 * The controller shows that step in place of the asked view. While the selection is part of the address the step is shown at its own address, which the caller writes with where to return to.
 */
export function leadToNeededStep(
  selection: NonNullable<VoterFacts['selection']>,
  address: (step: SelectionView) => string
): void {
  const { view, unmet } = resolve({ settings: OPEN_SETTINGS, selection }, { view: 'results' });
  if (unmet === 'electionsSettled' || unmet === 'constituenciesSettled') redirect(307, address(view as SelectionView));
}

/** For the load of a step of the selection: leaves for where the step's outcome leads, unless the step is shown. */
export function leadFromStep(view: SelectionView, outcome: SelectionOutcome, address: (route: Route) => string): void {
  const { via } = resolve({ settings: OPEN_SETTINGS, steps: { [view]: stepOf(outcome) } }, { view });
  if (via) redirect(307, address(VIEW_ROUTES[via.view]));
}

/** For the load of a view the project may not offer: leaves for where the controller leads instead. */
export function leadFromViewNotOffered(
  view: Extract<AskableView, 'nominations' | 'bookmarks' | 'comparison'>,
  settings: VoterSettings,
  address: (route: Route) => string
): void {
  // A closed project is shown as closed at any address, by the Voter App's layout.
  const { via } = resolve({ settings: { ...settings, closed: false } }, { view });
  if (via) redirect(307, address(VIEW_ROUTES[via.view]));
}
