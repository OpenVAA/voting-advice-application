/**
 * What carries each Voter App Command out, and the transport that runs them in the browser.
 */

import { log } from '@openvaa/app-shared';
import { commandError } from '#lib/commands/index.ts';
import { VOTER_APP_COMMANDS } from '#lib/commands/voter/index.ts';
import { resolve } from './controller';
import type { CommandInput, CommandTransport } from '#lib/commands/index.ts';
import type { VoterCommandFailure, VoterCommandSuccess } from '#lib/commands/voter/index.ts';
import type { VoterContext } from '../contexts/voter';
import type { Intent } from './views';
import type { VoterFlow } from './voterFlow.svelte';

type Registry = typeof VOTER_APP_COMMANDS;
type Context = { flow: VoterFlow; ctx: VoterContext };
type Reply = VoterCommandSuccess | { refused: VoterCommandFailure['type'] };
type Handlers = { [K in keyof Registry]: (context: Context, payload: CommandInput<Registry[K]>) => Reply };

/** Go to a view, and say at once what it leads to. */
function move({ flow }: Context, to: Intent, keepScroll = false): Reply {
  const { view, gate } = resolve(to, flow.facts);
  flow.go(to, undefined, keepScroll ? { reset: false } : undefined);
  return { shows: view, blockedBy: gate };
}

const HANDLERS: Handlers = {
  goTo: (context, { to, keepScroll }) => move(context, to, keepScroll),

  takeStep: (context, { step }) => {
    const offered = context.flow.steps[step];
    return offered ? move(context, offered.intent) : { refused: 'noSuchStep' };
  },

  chooseSelection: ({ flow }, ids) => {
    flow.choose(ids);
    return {};
  },

  startFromQuestion: ({ flow, ctx }, { questionId }): Reply => {
    const id = questionId ?? flow.question.question?.id;
    if (!id || !flow.facts.questions.all.some((q) => q.id === id)) return { refused: 'noQuestion' };
    ctx.selectedQuestionCategoryIds = ctx.opinionQuestionCategories.map((c) => c.id);
    ctx.firstQuestionId = id;
    ctx.track('question_startFrom', { questionId: id });
    const to: Intent = { view: 'question', questionId: id };
    flow.go(to, undefined, { replace: true, reset: false });
    return { shows: resolve(to, flow.facts).view };
  },

  chooseAnswerSaving: ({ flow, ctx }, { keep }): Reply => {
    if (flow.resolution?.view !== 'answerSaving') return { refused: 'notAsked' };
    ctx.answerSaving.choose(keep, 'beforeQuestions');
    return {};
  },

  answerQuestion: ({ flow, ctx }, { questionId, value }): Reply => {
    const shown = flow.question.question?.id;
    const id = questionId ?? shown;
    if (!id || !flow.facts.questions.all.some((q) => q.id === id)) return { refused: 'noQuestion' };
    if (id === shown) flow.question.setAnswer(value);
    else ctx.answers.setAnswer(id, value);
    return {};
  },

  deleteAnswer: ({ flow, ctx }, { questionId }): Reply => {
    const shown = flow.question.question?.id;
    const id = questionId ?? shown;
    if (!id || !flow.facts.questions.all.some((q) => q.id === id)) return { refused: 'noQuestion' };
    if (id === shown) flow.question.deleteAnswer();
    else ctx.answers.deleteAnswer(id);
    return {};
  }
};

/**
 * A transport that runs each Command where the voter's data is, in the browser: it checks the payload with the Command's schema, runs the handler and answers in the form every Command's caller gets.
 */
export function localTransport(context: Context): CommandTransport {
  return async (name, payload) => {
    if (!Object.hasOwn(VOTER_APP_COMMANDS, name)) return commandError(404);
    const command = name as keyof Registry;
    const parsed = VOTER_APP_COMMANDS[command].payload.safeParse(payload);
    if (!parsed.success)
      return {
        type: 'failure',
        status: 400,
        data: { type: 'error', error: 'Invalid input', issues: parsed.error.issues }
      };
    try {
      const handler = HANDLERS[command] as (context: Context, payload: unknown) => Reply;
      const reply = handler(context, parsed.data);
      return 'refused' in reply
        ? { type: 'failure', status: 409, data: { type: reply.refused } }
        : { type: 'success', status: 200, data: reply };
    } catch (err) {
      log.error('A Command did not complete.', { command, err });
      return commandError(500);
    }
  };
}
