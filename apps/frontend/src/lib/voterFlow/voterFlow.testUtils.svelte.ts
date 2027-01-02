/**
 * The real view controller over a fake voter context, for tests that mount a page, a layout or the menu.
 */

import { dynamicSettings, mergeSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { NO_SELECTION } from './selectionCookie';
import { VoterFlow } from './voterFlow.svelte';

type FlowContext = ConstructorParameters<typeof VoterFlow>[0];

/** What a fake context that leaves a member out is taken to hold: a project with nothing to choose, no questions and no answers. */
const DEFAULTS = {
  answers: { answers: {} },
  answerSaving: { choice: 'device' },
  appSettings: { ...staticSettings, ...dynamicSettings },
  bookmarks: { items: [] },
  chosenSelection: NO_SELECTION,
  locale: 'en',
  chooseSelection: () => undefined,
  constituenciesSelectable: false,
  dataRoot: new DataRoot(),
  electionsSelectable: false,
  electionsWithNominations: [],
  nominationCounts: {},
  opinionQuestions: [],
  resultsAvailable: false,
  selectedConstituencies: [],
  selectedElections: [],
  selectedQuestionBlocks: { blocks: [] },
  selectedQuestionCategoryIds: []
};

/**
 * Builds the flow a fake voter context carries as `flow`. Members the fake leaves out read as in `DEFAULTS`, its settings are laid over the default ones, and each member is read anew, so a fake with getters stays live.
 * @param context - The fake context.
 */
export function flowOf(context: object): VoterFlow {
  return new VoterFlow(
    new Proxy(context, {
      get(target, key) {
        if (!(key in target)) return Reflect.get(DEFAULTS, key);
        const value = Reflect.get(target, key);
        return key === 'appSettings' ? mergeSettings(DEFAULTS.appSettings, value) : value;
      }
    }) as FlowContext
  );
}

/**
 * Gives a fake voter context its `flow`.
 * @param context - The fake context.
 * @returns The same object.
 */
export function withFlow<TContext extends object>(context: TContext): TContext & { flow: VoterFlow } {
  return Object.assign(context, { flow: flowOf(context) });
}
