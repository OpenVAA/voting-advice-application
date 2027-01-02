import { CONTESTANT_MOVE_COMMANDS } from '#lib/commands/contestant/moves.ts';
import { localTransport, refuse } from '#lib/flow/index.ts';
import { explain, resolve } from './controller';
import type { MoveReply, ParentsReply } from '#lib/commands/contestant/moves.ts';
import type { CommandTransport } from '#lib/commands/index.ts';
import type { LocalCommandHandlers, LocalRefusal } from '#lib/flow/index.ts';
import type { ContestantFlow } from './contestantFlow.svelte';
import type { Intent } from './views';

/** Goes to a view and answers what the controller shows for it. */
async function move(
  flow: ContestantFlow,
  to: Intent,
  options?: { replace?: boolean }
): Promise<MoveReply | LocalRefusal> {
  const resolution = resolve(flow.facts, to);
  if (resolution.leaves) return refuse({ type: 'leavesApp' });
  await flow.go(to, options);
  const reason = explain(resolution);
  return { shows: resolution.view, ...(resolution.unmet && { unmet: resolution.unmet }), ...(reason && { reason }) };
}

const HANDLERS: LocalCommandHandlers<typeof CONTESTANT_MOVE_COMMANDS, ContestantFlow> = {
  goTo: (flow, { replace, entity = flow.intent?.entity, ...to }) => move(flow, { ...to, entity }, { replace }),
  takeStep: (flow) => (flow.next ? move(flow, flow.next) : refuse({ type: 'noStep' })),
  listNominationParents: async (flow, { contests }) => {
    const options = flow.intent?.entity && (await flow.parentOptions(contests));
    if (!options) return refuse({ type: 'refused' });
    return {
      parents: options.map(({ entity: { type, id, name }, nominatedIn }) => ({ type, id, name, nominatedIn }))
    } as ParentsReply;
  }
};

/** The transport of the move Commands, which runs them over the browser's side of the view controller. */
export function moveTransport(flow: () => ContestantFlow): CommandTransport {
  return localTransport(CONTESTANT_MOVE_COMMANDS, HANDLERS, flow);
}
