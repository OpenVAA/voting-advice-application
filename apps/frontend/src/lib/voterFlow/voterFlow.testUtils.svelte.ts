/**
 * The real view controller over a fake voter context, for tests that mount a page, a layout or the menu.
 */

import { dynamicSettings, mergeSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { createCommandCallers } from '#lib/commands/index.ts';
import { voterTransport } from './commandHandlers';
import { NO_SELECTION } from './selectionCookie';
import { VoterFlow } from './voterFlow.svelte';
import type { AppCommands } from '#lib/commands/app/index.ts';
import type { VoterAppCommands } from '#lib/commands/voter/index.ts';
import type { VoterCommandContext, VoterStates } from './commandHandlers';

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
 * Gives a fake voter context its `flow` and its `commands`, which run their real handlers.
 * @param context - The fake context.
 * @param states - The states the handlers change, those a test reaches.
 * @returns The same object.
 */
export function withFlow<TContext extends object>(
  context: TContext,
  states: Partial<VoterStates> = {}
): TContext & { flow: VoterFlow; commands: VoterAppCommands } {
  const commands = createCommandCallers<VoterAppCommands>(
    voterTransport(() => ({ ctx: context, states }) as unknown as VoterCommandContext, {} as AppCommands)
  );
  return Object.assign(context, { flow: flowOf(context), commands });
}
