import { redirect } from '@sveltejs/kit';
import { placeResults, resolve } from './controller';
import { OPEN_SETTINGS, stepOf } from './readFacts';
import { addressCarrying } from './selectionCookie';
import { VIEW_ROUTES } from './views';
import type { Route, SelectionOutcome } from '#lib/routes/index.ts';
import type { VoterFacts, VoterSettings } from './facts';
import type { ChosenSelection } from './selectionCookie';
import type { AskableView, Intent, SelectionView } from './views';

/**
 * What the loads of the Voter App call: each asks the controller and leaves for another address when it says so.
 *
 * A caller hands over how its own address is written (`address`), because what an address carries beside the view, such as the selection and where to return to, is the caller's.
 */

/**
 * For the load of the views that need the selection: the step of the selection that is still the voter's to take, which is shown in place of the asked view.
 */
export function neededStep(selection: NonNullable<VoterFacts['selection']>): SelectionView | undefined {
  const { view, unmet } = resolve({ settings: OPEN_SETTINGS, selection }, { view: 'results' });
  return unmet === 'electionsSettled' || unmet === 'constituenciesSettled' ? (view as SelectionView) : undefined;
}

/**
 * For the load of the views that need the selection: reads the same address again with the elections that the offer left as the only choice, which are then kept as the voter's.
 * @param choice - What the offer implies beyond the voter's own choice; nothing happens when it names no election.
 */
export function readAgainWithOnlyChoice(url: Parameters<typeof addressCarrying>[0], choice: ChosenSelection): void {
  if (choice.electionId.length) redirect(307, addressCarrying(url, choice));
}

/**
 * For the load of the results: leaves for the corrected address, when the one asked for names half of a candidate or party or an election that is not the voter's, or leaves out the only one chosen.
 * @param intent - What the address asks for.
 * @param chosen - The elections the voter chose.
 */
export function leadToCorrectedResults(
  intent: Intent | undefined,
  chosen: ReadonlyArray<string>,
  address: (to: Intent) => string
): void {
  if (intent?.view !== 'results') return;
  const { corrected } = placeResults(intent, { chosen, elections: [] });
  if (corrected) redirect(307, address(corrected));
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
