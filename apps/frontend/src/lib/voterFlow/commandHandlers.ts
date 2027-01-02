/**
 * What carries each Command of the Voter App out. Everything that changes the voter's data goes through here: the methods of the voter context call these Commands, and the states that hold the data are given to nobody else.
 */

import { isEmptyValue } from '@openvaa/core';
import { tick, untrack } from 'svelte';
import { VOTER_APP_COMMANDS } from '#lib/commands/voter/index.ts';
import { localTransport, refuse } from '#lib/flow/index.ts';
import { resolve } from './controller';
import { explain } from './notes';
import { sameSelection } from './selectionCookie';
import { bookmarkKey } from '../contexts/voter/bookmarkState.svelte';
import type { Id } from '@openvaa/core';
import type { Answer, AnyNominationVariant, AnyQuestionVariant } from '@openvaa/data';
import type { AppCommands } from '#lib/commands/app/index.ts';
import type { CommandTransport } from '#lib/commands/index.ts';
import type { VoterMoveReply, VoterRefusal } from '#lib/commands/voter/index.ts';
import type { AnswerState, BookmarkState, VoterContext } from '#lib/contexts/voter/index.ts';
import type { PinnedQuestionState } from '#lib/contexts/voter/pinnedQuestionState.type.ts';
import type { QuestionWeightState } from '#lib/contexts/voter/questionWeightState.type.ts';
import type { LocalCommandHandlers, LocalRefusal } from '#lib/flow/index.ts';
import type { AnswerSavingState } from '#lib/privacy/answerSavingState.svelte.ts';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';
import type { ChosenSelection } from './selectionCookie';
import type { Intent } from './views';

/** The voter's data as the handlers change it. */
export type VoterStates = {
  answers: AnswerState;
  answerSaving: AnswerSavingState;
  bookmarks: BookmarkState;
  pinnedQuestions: PinnedQuestionState;
  questionWeights: QuestionWeightState;
  keepSelection: (selection: Partial<ChosenSelection>) => void;
  selectCategories: (ids: Array<Id>) => void;
  setFirstQuestion: (id: Id | null) => void;
  setQuestionOrder: (order: QuestionOrder) => void;
  setResultsPreviewOpen: (open: boolean) => void;
  clear: (options: { keepBookmarks: boolean }) => void;
};

/** What the handlers work with: the voter context to read, and the states to change. */
export type VoterCommandContext = { ctx: VoterContext; states: VoterStates };

type Refusal = LocalRefusal<VoterRefusal>;

function refused(type: VoterRefusal['type'], unmet?: string): Refusal {
  return refuse<VoterRefusal>({ type, ...(unmet && { unmet }) });
}

/** Goes to a view and answers what is then on the screen. */
async function move(
  { ctx: { flow } }: VoterCommandContext,
  to: Intent,
  options?: { replace?: boolean; reset?: boolean }
): Promise<VoterMoveReply> {
  const before = resolve(flow.facts, to);
  await flow.go(to, options);
  await tick();
  const after = flow.resolution;
  const unmet = after.unmet ?? (after.view === to.view ? undefined : before.unmet);
  return { shows: after.view, ...(unmet && { unmet, reason: explain(unmet) }) };
}

/** An opinion question, also one outside the voter's selection, which the details of a shared link may show. */
function questionOf({ ctx }: VoterCommandContext, id: Id): AnyQuestionVariant | undefined {
  return ctx.dataRoot.questions?.find((question) => question.id === id && question.category.isOpinion);
}

function nominationOf(
  { ctx }: VoterCommandContext,
  { entityType, entityId, electionId, constituencyId }: Parameters<typeof bookmarkKey>[0]
): AnyNominationVariant | undefined {
  return ctx.dataRoot
    .getNominationsForEntity({ type: entityType, id: entityId })
    .find(({ data }) => data.electionId === electionId && data.constituencyId === constituencyId) as
    AnyNominationVariant | undefined;
}

/** Does what may change the selection, and has the data of a changed one read for the view on the screen. */
async function changeSelection(ctx: VoterCommandContext['ctx'], change: () => void): Promise<void> {
  const before = ctx.chosenSelection;
  change();
  if (!sameSelection(before, ctx.chosenSelection)) await ctx.flow.readSelectionAnew();
}

const HANDLERS: LocalCommandHandlers<typeof VOTER_APP_COMMANDS, VoterCommandContext> = {
  goTo: (context, { replace, ...to }) => move(context, to, { replace }),

  takeStep: (context, { step }) => {
    const offered = context.ctx.flow.steps[step];
    if (!offered || offered.blockedBy) return refused('noStep', offered?.blockedBy);
    return move(context, offered.intent, { reset: offered.intent.view !== 'question' });
  },

  chooseSelection: async ({ ctx, states }, selection) => {
    const { elections, constituencies } = ctx.dataRoot;
    // Before the project's elections are read, a selection is taken as it is, and the context forgets it if it turns out unknown.
    const isUnknown =
      elections.length > 0 &&
      (selection.electionId?.some((id) => !elections.some((e) => e.id === id)) ||
        selection.constituencyId?.some((id) => !constituencies.some((c) => c.id === id)));
    if (isUnknown) return refused('unknown');
    await changeSelection(ctx, () => states.keepSelection(selection));
  },

  chooseCategories: ({ ctx, states }, { categoryIds }) => {
    if (categoryIds.some((id) => !ctx.opinionQuestionCategories.some((c) => c.id === id))) return refused('unknown');
    states.selectCategories(categoryIds);
  },

  startFromQuestion: async (context, { questionId }) => {
    const { ctx, states } = context;
    if (questionId === null) return states.setFirstQuestion(null);
    if (!questionOf(context, questionId)) return refused('unknown');
    states.selectCategories(ctx.opinionQuestionCategories.map((c) => c.id));
    states.setFirstQuestion(questionId);
    ctx.track('question_startFrom', { questionId });
    if (ctx.flow.question.question?.id !== questionId)
      await ctx.flow.go({ view: 'question', questionId }, { reset: false });
  },

  answerQuestion: (context, { questionId, value }) => {
    const question = questionOf(context, questionId);
    if (!question) return refused('unknown');
    // No choice at all is no answer, also where the question lets one choose none.
    if (isEmptyValue(value) || !question.isAnswered({ value })) return refused('invalidValue');
    context.states.answers.setAnswer(questionId, question.ensureValue(value) as Answer['value']);
  },

  deleteAnswer: ({ states }, { questionId }) => {
    if (states.answers.answers[questionId] != null) states.answers.deleteAnswer(questionId);
  },

  setImportance: (context, { questionId, weight }) => {
    const { questionWeights } = context.states;
    if (!questionWeights.enabled) return refused('notOffered');
    if (!questionOf(context, questionId)) return refused('unknown');
    if (!questionWeights.options.some((option) => option.weight === weight)) return refused('invalidValue');
    questionWeights.setWeight(questionId, weight);
  },

  pinQuestion: (context, { questionId, pinned }) => {
    const { pinnedQuestions } = context.states;
    if (!pinnedQuestions.enabled) return refused('notOffered');
    if (!questionOf(context, questionId)) return refused('unknown');
    if (pinnedQuestions.isPinned(questionId) !== pinned) pinnedQuestions.toggle(questionId);
  },

  chooseAnswerSaving: ({ states }, { keep, from }) => states.answerSaving.choose(keep, from),

  clearAnswers: ({ ctx, states }, options) => changeSelection(ctx, () => states.clear(options)),

  saveEntity: (context, { saved, ...bookmark }) => {
    const { bookmarks } = context.states;
    if (!bookmarks.enabled) return refused('notOffered');
    const key = bookmarkKey(bookmark);
    if (bookmarks.items.some((item) => bookmarkKey(item) === key) === saved) return;
    const nomination = nominationOf(context, bookmark);
    if (nomination) bookmarks.toggle(nomination);
    else if (saved) return refused('unknown');
    else bookmarks.remove([bookmark]);
  },

  removeSaved: ({ states }, { bookmarks }) => {
    if (!states.bookmarks.enabled) return refused('notOffered');
    states.bookmarks.remove(bookmarks);
  },

  compareEntity: ({ ctx: { flow } }, { nominationId, compared }) => {
    if (!flow.comparison) return refused('notShown');
    if (!flow.comparison.setCompared(nominationId, compared)) return refused('unknown');
  },

  orderQuestions: ({ ctx: { flow }, states }, { of, order }) => {
    if (of === 'details') return states.setQuestionOrder(order);
    if (!flow.comparison) return refused('notShown');
    flow.comparison.setOrder(order);
  },

  setFilter: ({ ctx: { filterContext } }, { filter, ...rules }) => {
    if (!filterContext.filterGroup) return refused('notShown');
    if (!filterContext.filterGroup.filters.some(({ id }) => id === filter)) return refused('unknown');
    if (!filterContext.setFilter(filter, rules)) return refused('invalidValue');
  },

  resetFilters: ({ ctx: { filterContext } }) => {
    if (!filterContext.filterGroup) return refused('notShown');
    filterContext.resetFilters();
  },

  searchList: ({ ctx: { filterContext } }, { text }) => {
    if (!filterContext.searchFilter) return refused('notShown');
    filterContext.searchFilter.include = text;
  },

  openResultsPreview: ({ ctx, states }, { open }) => {
    if (!ctx.resultsPreview) return refused('notOffered');
    states.setResultsPreviewOpen(open);
  }
};

/**
 * The transport of the Voter App's Commands, which runs them in the browser and passes those every app has to the app context's.
 */
export function voterTransport(context: () => VoterCommandContext, appCommands: AppCommands): CommandTransport {
  const own = localTransport(VOTER_APP_COMMANDS, HANDLERS, context);
  const apps = appCommands as unknown as Record<string, (payload: unknown) => ReturnType<CommandTransport>>;
  return (name, payload) =>
    // A Command called from an effect must not make the effect follow what its handler reads.
    untrack(() => (Object.hasOwn(VOTER_APP_COMMANDS, name) ? own(name, payload) : apps[name](payload)));
}
