import { availabilityOf } from '#lib/flow/index.ts';
import { answersNeeded } from './facts';
import { ASKABLE_VIEWS, isAnsweringView, isLocatedView, isSelectionView } from './views';
import type { EntityType } from '@openvaa/data';
import type { FlowAvailability, FlowResolution } from '#lib/flow/index.ts';
import type { QuestionFact, ResultsFact, VoterFacts } from './facts';
import type { AskableView, ConditionId, Intent, SelectionView, VoterView } from './views';

/**
 * # The Voter App's view controller
 *
 * One pure function decides what a voter who asks for a view is shown: the view itself, another view in its place, or another address. The loads, the layouts, the menu and the buttons that continue ask it with the same facts, so none holds a rule of its own.
 *
 * The order of the selection (`#lib/routes`) stays where it is: which step is needed, and what the address of a step does, are facts here.
 */

/** What is shown for an intent. */
export type Resolution = FlowResolution<VoterView, Intent, ConditionId, VoterFacts> & {
  /** The question shown, when the view is `question`. */
  readonly questionId?: string;
  readonly categoryId?: string;
};

/** Decides what is shown for an intent, as far as the facts reach. */
export function resolve(facts: VoterFacts, intent: Intent): Resolution {
  return decide(facts, intent, undefined, undefined, 0);
}

function decide(
  facts: VoterFacts,
  intent: Intent,
  first: ConditionId | undefined,
  via: Intent | undefined,
  hops: number
): Resolution {
  if (hops > MAX_HOPS) throw new Error(`The view '${intent.view}' is forwarded in a circle.`);
  const { view, questionId, categoryId } = intent;
  const { settings } = facts;
  const shown = {
    view,
    forwarded: first !== undefined,
    ...(questionId && { questionId }),
    ...(categoryId && { categoryId }),
    unmet: first,
    via
  };
  function show(rest?: Partial<Resolution>): Resolution {
    return { ...shown, ...rest };
  }
  function wait(pending: keyof VoterFacts): Resolution {
    return { ...shown, pending };
  }
  function inPlace(other: VoterView, unmet: ConditionId): Resolution {
    return { ...shown, view: other, unmet: first ?? unmet };
  }
  function forward(to: Intent, unmet: ConditionId): Resolution {
    return decide(facts, to, first ?? unmet, via ?? to, hops + 1);
  }

  if (settings.closed) return inPlace('maintenance', 'projectOpen');

  if (view === 'nominations' && !settings.showAllNominations) return forward({ view: 'home' }, 'nominationsOn');
  if ((view === 'bookmarks' || view === 'comparison') && !settings.bookmarks)
    return forward({ view: 'results' }, 'bookmarksOn');
  if (view === 'comparison' && !settings.comparison) return forward({ view: 'results' }, 'comparisonOn');

  if (isSelectionView(view)) {
    const step = facts.steps?.[view];
    if (!step) return wait('steps');
    if (step === 'other') return forward({ view: otherStep(view) }, 'stepInOrder');
    if (step === 'done') return forward({ view: 'questionsIntro' }, 'choiceLeft');
    return show();
  }
  if (!isLocatedView(view)) return show();

  const { selection } = facts;
  if (!selection) return wait('selection');
  for (const step of [selection.first, otherStep(selection.first)])
    if (selection[step] === 'needed')
      return inPlace(step, step === 'elections' ? 'electionsSettled' : 'constituenciesSettled');
  if (facts.visit === 'full') return inPlace('full', 'visitAdmitted');
  if (facts.data === 'error') return inPlace('loadError', 'dataReady');
  if (!facts.visit) return wait('visit');
  if (!facts.data) return wait('data');
  if (view === 'results' && intent.malformed === 'segment') return inPlace('notFound', 'addressKnown');
  if (!isAnsweringView(view)) return show();

  const { questions } = facts;
  if (!questions) return wait('questions');
  if (!questions.all.length) return inPlace('noQuestions', 'hasQuestions');
  if (settings.asksSavingBeforeQuestions) {
    if (facts.savingChosen === undefined) return wait('savingChosen');
    if (!facts.savingChosen) return inPlace('answerSaving', 'savingDecided');
  }
  const selected = questions.blocks.flat();
  switch (view) {
    case 'questionsIntro':
      return settings.showQuestionsIntro ? show() : forward(firstStep(facts), 'introShown');
    case 'categoryIntro': {
      if (settings.showCategoryIntros) return show();
      const block = questions.blocks.find((b) => b[0]?.categoryId === categoryId);
      return forward({ view: 'question', ...(block && { questionId: block[0].id }) }, 'categoryIntrosShown');
    }
    case 'question': {
      if (!questionId)
        return selected[0] ? show({ questionId: selected[0].id }) : inPlace('noQuestions', 'hasQuestions');
      if (!questions.all.some((q) => q.id === questionId)) return inPlace('notFound', 'questionKnown');
      if (!selected.some((q) => q.id === questionId)) return forward({ view: 'questionsIntro' }, 'questionChosen');
      return show();
    }
  }
}

/** More forwards than any chain of views has. Facts that contradict each other, such as each step of the selection sending to the other, would go round for ever. */
const MAX_HOPS = 6;

function otherStep(step: SelectionView): SelectionView {
  return step === 'elections' ? 'constituencies' : 'elections';
}

/** Where the answering starts: the first category's introduction, or the first question. */
function firstStep({ settings, questions }: VoterFacts): Intent {
  const categoryId = questions?.blocks[0]?.[0]?.categoryId;
  return settings.showCategoryIntros && categoryId ? { view: 'categoryIntro', categoryId } : { view: 'question' };
}

/** Whether enough categories are chosen to reach the results. */
export function categoriesChosen(facts: VoterFacts): boolean {
  const { questions } = facts;
  return !!questions && questions.chosenCategories > 0 && questions.blocks.flat().length >= answersNeeded(facts);
}

/**
 * What a step says on its button:
 * - `start`, `continue`: the only way on.
 * - `next`, `skip`: from a question that is answered, and from one that is not.
 * - `results`: from the last question, answered.
 * - `previous`, `back`: to the question before, and out of the questions.
 * - `skipCategory`, `skipToResults`: past a category.
 */
export type StepLabel =
  'start' | 'continue' | 'next' | 'skip' | 'results' | 'previous' | 'back' | 'skipCategory' | 'skipToResults';

export type Step = {
  readonly intent: Intent;
  readonly label: StepLabel;
  /** The step cannot be taken until this condition is met. */
  readonly blockedBy?: ConditionId;
};

export type Steps = {
  readonly next?: Step;
  readonly previous?: Step;
  /** A second way forward that leaves something out. */
  readonly skip?: Step;
};

/** The steps from a shown view. A view shown in place of another has none: meeting its condition shows the asked view. */
export function steps(facts: VoterFacts, shown: Intent): Steps {
  const { settings, questions } = facts;
  const blocks = questions?.blocks ?? [];
  const selected = blocks.flat();
  /** Where the selection starts. The step's own address leads on when nothing is left to choose there. */
  const select: Intent = { view: facts.selection?.first ?? 'elections' };
  switch (shown.view) {
    case 'home':
      return { next: { intent: settings.skipIntro ? select : { view: 'intro' }, label: 'start' } };
    case 'intro':
      return { next: { intent: select, label: 'continue' } };
    case 'elections':
    case 'constituencies': {
      const { view } = shown;
      const other = otherStep(view);
      // The step taken first leads on to the other one, unless nothing is left to choose there.
      const leadsToOther = facts.selection?.first === view && facts.steps?.[other] !== 'done';
      return {
        next: {
          intent: { view: leadsToOther ? other : 'questionsIntro' },
          label: 'continue',
          ...(facts.selection?.[view] === 'needed' && {
            blockedBy: view === 'elections' ? ('electionsSettled' as const) : ('constituenciesSettled' as const)
          })
        }
      };
    }
    case 'questionsIntro':
      return {
        next: {
          intent: firstStep(facts),
          label: 'start',
          ...(!categoriesChosen(facts) && { blockedBy: 'categoriesChosen' as const })
        }
      };
    case 'categoryIntro': {
      const index = blocks.findIndex((b) => b[0]?.categoryId === shown.categoryId);
      const block: ReadonlyArray<QuestionFact> | undefined = blocks[index];
      const nextBlock: ReadonlyArray<QuestionFact> | undefined = index < 0 ? undefined : blocks[index + 1];
      return {
        next: { intent: { view: 'question', ...(block && { questionId: block[0].id }) }, label: 'continue' },
        ...(settings.allowCategorySkip && {
          skip: nextBlock
            ? { intent: { view: 'categoryIntro', categoryId: nextBlock[0].categoryId }, label: 'skipCategory' }
            : { intent: { view: 'results' }, label: 'skipToResults' }
        })
      };
    }
    case 'question': {
      const index = shown.questionId ? selected.findIndex((q) => q.id === shown.questionId) : selected.length ? 0 : -1;
      if (index < 0) return {};
      const question = selected[index];
      const after: QuestionFact | undefined = selected[index + 1];
      const before: QuestionFact | undefined = selected[index - 1];
      // A category begins with its introduction, but only on the way forward.
      const beginsCategory = !!after && blocks.some((b) => b[0]?.id === after.id);
      return {
        next: after
          ? {
              intent:
                settings.showCategoryIntros && beginsCategory
                  ? { view: 'categoryIntro', categoryId: after.categoryId }
                  : { view: 'question', questionId: after.id },
              label: question.answered ? 'next' : 'skip'
            }
          : { intent: { view: 'results' }, label: question.answered ? 'results' : 'skip' },
        previous: before
          ? { intent: { view: 'question', questionId: before.id }, label: 'previous' }
          : {
              intent: { view: settings.showQuestionsIntro ? 'questionsIntro' : settings.skipIntro ? 'home' : 'intro' },
              label: 'back'
            }
      };
    }
    default:
      return {};
  }
}

/** Whether each view can be opened now, and the condition that closes it: what a menu and a program read. */
export function availability(facts: VoterFacts): Array<FlowAvailability<AskableView, ConditionId>> {
  return availabilityOf<AskableView, ConditionId, Intent>(
    (intent) => resolve(facts, intent),
    ASKABLE_VIEWS.map((view) => ({ view }))
  );
}

export type Suggestion = {
  readonly intent: Intent;
  readonly reason:
    | 'chooseElections'
    | 'chooseConstituencies'
    | 'startAnswering'
    | 'continueAnswering'
    | 'seeResults'
    | 'browseResults'
    | 'compareBookmarks';
};

/** What the voter would best do next, the most useful first, wherever they are now. */
export function suggest(facts: VoterFacts): Array<Suggestion> {
  const { settings, selection, questions } = facts;
  if (settings.closed || facts.visit === 'full' || !selection) return [];
  const located = resolve(facts, { view: 'results' });
  if (located.view === 'elections') return [{ intent: { view: 'elections' }, reason: 'chooseElections' }];
  if (located.view === 'constituencies')
    return [{ intent: { view: 'constituencies' }, reason: 'chooseConstituencies' }];

  const browse: Suggestion = { intent: { view: 'results' }, reason: 'browseResults' };
  const out = new Array<Suggestion>();
  if (!questions?.all.length) out.push(browse);
  else if (!questions.all.some((q) => q.answered))
    out.push({ intent: { view: 'questionsIntro' }, reason: 'startAnswering' }, browse);
  else {
    const unanswered = questions.blocks.flat().find((q) => !q.answered);
    const go: Array<Suggestion> = unanswered
      ? [{ intent: { view: 'question', questionId: unanswered.id }, reason: 'continueAnswering' }]
      : [];
    if (facts.resultsAvailable) out.push({ intent: { view: 'results' }, reason: 'seeResults' }, ...go);
    else out.push(...go, browse);
  }
  if (settings.bookmarks && settings.comparison && (facts.bookmarkCount ?? 0) > 1)
    out.push({ intent: { view: 'comparison' }, reason: 'compareBookmarks' });
  return out;
}

/** The place within the results: the election and the list shown, and the open details. */
export type ResultsPlace = {
  /** The election asked for, or the only one with a list. One asked for that the voter's selection does not hold stays, for the details of a shared link. */
  readonly electionId?: string;
  /** The list asked for where the election has it, else the election's first. */
  readonly tab?: EntityType;
  readonly entity?: Intent['entity'];
};

/**
 * Decides the place within the results from what an address asks for.
 *
 * `corrected` is the intent whose address the voter is taken to instead: without half-named details, without an election that is not among the chosen ones, and with the election when only one is chosen. An address with open details is left as it is, since a shared link may name what the voter's selection does not hold.
 * @param intent - What the address asks for. Any other view than the results asks for no place.
 */
export function placeResults(
  intent: Intent | undefined,
  results: ResultsFact | undefined
): { place: ResultsPlace; corrected?: Intent } {
  const { electionId, tab, entity, malformed } =
    intent?.view === 'results' ? intent : ({ view: 'results' } satisfies Intent);
  const listed = results?.elections.filter((e) => e.listed) ?? [];
  const election = electionId
    ? results?.elections.find((e) => e.id === electionId)
    : listed.length === 1
      ? listed[0]
      : undefined;
  const tabs = election?.tabs ?? [];
  const place: ResultsPlace = {
    electionId: electionId ?? election?.id,
    tab: tab && tabs.includes(tab) ? tab : tabs[0],
    ...(entity && { entity })
  };
  if (malformed === 'details')
    return { place, corrected: { view: 'results', ...(electionId && { electionId }), ...(tab && { tab }) } };
  if (malformed || entity || !results?.chosen.length) return { place };
  const { chosen } = results;
  if (electionId && !chosen.includes(electionId)) return { place, corrected: { view: 'results' } };
  if (!electionId && chosen.length === 1) return { place, corrected: { view: 'results', electionId: chosen[0] } };
  return { place };
}
