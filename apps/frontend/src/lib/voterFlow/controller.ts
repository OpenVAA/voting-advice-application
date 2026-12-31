/**
 * The Voter App's view controller: from the facts and what the voter wants to see, which view is shown, what the steps from it are, which views are open, and what the voter would best do next.
 *
 * Every function is pure. See `views.ts` for the conditions.
 */

import { answeredCount, hasEnoughAnswers } from './facts';
import { GATES, VIEW_GATES } from './views';
import type { QuestionFact, VoterFacts } from './facts';
import type { GateId, Intent, OpenViewId, ViewId } from './views';

export type Resolution = {
  /**
   * - `shown`: the view of `intent`.
   * - `gated`: another view in its place until `gate` is met. The address stays, so the view of `intent` follows by itself.
   */
  kind: 'shown' | 'gated';
  view: ViewId;
  /** The intent the view is shown for, with the question or category it names filled in. */
  intent: Intent;
  /** Whether the wanted view is not served and `intent` replaces it. The address then changes to `intent`. */
  forwarded: boolean;
  /** The unmet condition of a `gated` resolution. */
  gate?: GateId;
};

const MAX_FORWARDS = 6;

/** Decide the view for what the voter wants to see. */
export function resolve(intent: Intent, facts: VoterFacts, forwards = 0): Resolution {
  if (forwards > MAX_FORWARDS) throw new Error(`The view '${intent.view}' is forwarded in a circle.`);
  function forward(to: Intent): Resolution {
    return { ...resolve(to, facts, forwards + 1), forwarded: true };
  }

  for (const id of ['projectOpen' as const, ...VIEW_GATES[intent.view](facts)]) {
    const gate = GATES[id];
    if (gate.met(facts)) continue;
    if (gate.fallback) return forward(gate.fallback);
    return { kind: 'gated', view: gate.view!(facts), intent, gate: id, forwarded: false };
  }

  const { selected, all } = facts.questions;
  const first = selected[0];
  switch (intent.view) {
    // A step that needs no choice leads on.
    case 'elections':
      if (facts.selection.elections === 'implied') return forward({ view: 'questionsIntro' });
      break;
    case 'constituencies':
      if (facts.selection.constituencies === 'implied') return forward({ view: 'questionsIntro' });
      break;
    case 'questionsIntro':
      if (!facts.settings.showQuestionsIntro) return forward(firstStep(facts));
      break;
    case 'categoryIntro': {
      const question = selected.find((q) => q.categoryId === intent.categoryId);
      if (!question) return forward({ view: 'questionsIntro' });
      if (!facts.settings.showCategoryIntros) return forward({ view: 'question', questionId: question.id });
      break;
    }
    case 'question': {
      if (!first) return { kind: 'gated', view: 'noQuestions', intent, gate: 'hasQuestions', forwarded: false };
      if (!intent.questionId)
        return { kind: 'shown', view: 'question', intent: { ...intent, questionId: first.id }, forwarded: false };
      if (!all.some((q) => q.id === intent.questionId))
        return { kind: 'gated', view: 'notFound', intent, forwarded: false };
      // A question outside the chosen categories.
      if (!selected.some((q) => q.id === intent.questionId)) return forward({ view: 'questionsIntro' });
      break;
    }
    case 'results': {
      const { corrected } = placeResults(intent, facts);
      if (corrected) return forward(corrected);
    }
  }
  return { kind: 'shown', view: intent.view, intent, forwarded: false };
}

/** Where the answering starts: the first category's intro, or the first question. */
function firstStep(facts: VoterFacts): Intent {
  const first = facts.questions.selected[0];
  return facts.settings.showCategoryIntros && first
    ? { view: 'categoryIntro', categoryId: first.categoryId }
    : { view: 'question', questionId: first?.id };
}

export type StepLabel =
  'start' | 'continue' | 'next' | 'skip' | 'previous' | 'back' | 'results' | 'skipCategory' | 'skipToResults';

export type Step = {
  intent: Intent;
  label: StepLabel;
  /** The step cannot be taken until this condition is met. */
  blockedBy?: GateId;
};

export type Steps = {
  next?: Step;
  previous?: Step;
  /** A second way forward that leaves something out. */
  skip?: Step;
};

/** The steps from a shown view. A view shown as a gate has none: meeting its condition shows the wanted view. */
export function steps(shown: Intent, facts: VoterFacts): Steps {
  const { settings } = facts;
  const { selected } = facts.questions;
  const start: Intent = { view: 'questionsIntro' };
  switch (shown.view) {
    case 'home':
      return { next: { intent: settings.skipIntro ? start : { view: 'intro' }, label: 'start' } };
    case 'intro':
    case 'elections':
    case 'constituencies':
      return { next: { intent: start, label: 'continue' } };
    case 'questionsIntro':
      return {
        next: {
          intent: firstStep(facts),
          label: 'start',
          ...(GATES.categoriesChosen.met(facts) ? {} : { blockedBy: 'categoriesChosen' as const })
        }
      };
    case 'categoryIntro': {
      const index = selected.findIndex((q) => q.categoryId === shown.categoryId);
      if (index < 0) return {};
      const nextCategory = selected.slice(index).find((q) => q.categoryId !== shown.categoryId);
      return {
        next: { intent: { view: 'question', questionId: selected[index].id }, label: 'continue' },
        ...(settings.allowCategorySkip
          ? {
              skip: nextCategory
                ? { intent: { view: 'categoryIntro', categoryId: nextCategory.categoryId }, label: 'skipCategory' }
                : { intent: { view: 'results' }, label: 'skipToResults' }
            }
          : {})
      };
    }
    case 'question': {
      const index = selected.findIndex((q) => q.id === shown.questionId);
      if (index < 0) return {};
      const question = selected[index];
      const after: QuestionFact | undefined = selected[index + 1];
      const before: QuestionFact | undefined = selected[index - 1];
      return {
        next: after
          ? {
              // A new category begins with its intro, but only on the way forward.
              intent:
                settings.showCategoryIntros && after.categoryId !== question.categoryId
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

export type Availability = {
  /**
   * - `open`: shown when asked for.
   * - `gated`: asked for, it leads through `gate` first.
   * - `off`: not part of this project, or nothing to choose there.
   */
  status: 'open' | 'gated' | 'off';
  gate?: GateId;
};

const OPEN_VIEWS = Object.keys(VIEW_GATES) as Array<OpenViewId>;

/** Which views the voter can reach now, for the menu and for links. */
export function availability(facts: VoterFacts): Record<OpenViewId, Availability> {
  return Object.fromEntries(
    OPEN_VIEWS.map((view) => {
      const { kind, gate, forwarded } = resolve({ view }, facts);
      // A view that leads elsewhere when asked for by itself is not offered. The questions intro stands for the questions.
      if (forwarded && view !== 'questionsIntro') return [view, { status: 'off' }];
      if (kind === 'gated') return [view, { status: 'gated', gate }];
      return [view, { status: 'open' }];
    })
  ) as Record<OpenViewId, Availability>;
}

export type Suggestion = {
  intent: Intent;
  reason:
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
  if (facts.settings.projectClosed || facts.visit === 'full') return [];
  if (facts.base !== 'ready') return [];
  const selectionGate = resolve({ view: 'results' }, facts);
  if (selectionGate.view === 'elections') return [{ intent: { view: 'elections' }, reason: 'chooseElections' }];
  if (selectionGate.view === 'constituencies')
    return [{ intent: { view: 'constituencies' }, reason: 'chooseConstituencies' }];

  const out: Array<Suggestion> = [];
  const { all, selected } = facts.questions;
  const unanswered = selected.find((q) => !q.answered);
  const results: Suggestion = { intent: { view: 'results' }, reason: 'seeResults' };
  const browse: Suggestion = { intent: { view: 'results' }, reason: 'browseResults' };
  if (!all.length) out.push(browse);
  else if (!answeredCount(facts)) out.push({ intent: { view: 'questionsIntro' }, reason: 'startAnswering' }, browse);
  else {
    const go: Suggestion | undefined = unanswered && {
      intent: { view: 'question', questionId: unanswered.id },
      reason: 'continueAnswering'
    };
    if (hasEnoughAnswers(facts)) out.push(results, ...(go ? [go] : []));
    else out.push(...(go ? [go] : []), browse);
  }
  if (facts.settings.comparison && facts.settings.bookmarks && facts.bookmarkCount > 1)
    out.push({ intent: { view: 'comparison' }, reason: 'compareBookmarks' });
  return out;
}

export type Condition = {
  gate: GateId;
  met: boolean;
  /** The view shown until the condition is met. */
  resolvedBy?: ViewId;
  /** For a condition the voter cannot meet: where the view leads instead. */
  leadsTo?: Intent;
};

/** The conditions of every view in the order they are checked, and which are met now: the routing logic as data. */
export function explain(facts: VoterFacts): Record<OpenViewId, Array<Condition>> {
  return Object.fromEntries(
    OPEN_VIEWS.map((view) => [
      view,
      ['projectOpen' as const, ...VIEW_GATES[view](facts)].map((gate) => {
        const { met, view: resolver, fallback } = GATES[gate];
        return { gate, met: met(facts), resolvedBy: resolver?.(facts), leadsTo: fallback };
      })
    ])
  ) as Record<OpenViewId, Array<Condition>>;
}

/**
 * Something to tell the voter over the shown view, without replacing it:
 * - `linkedEntityElsewhere`: the candidate or party the address names is not nominated in the voter's selection.
 * - `linkedEntityMissing`: it is nominated nowhere.
 * - `linkedEntitySuggestsSelection`: a picker is shown, and where the named candidate or party is nominated is known.
 */
export type NoticeId = 'linkedEntityElsewhere' | 'linkedEntityMissing' | 'linkedEntitySuggestsSelection';

/** The notices over a resolved view. */
export function notices({ intent, view }: Resolution, facts: VoterFacts): Array<NoticeId> {
  if (!intent.entity) return [];
  if (view === 'results') {
    if (facts.linked === 'placed') return ['linkedEntityElsewhere'];
    if (facts.linked === 'missing') return ['linkedEntityMissing'];
  }
  if ((view === 'elections' || view === 'constituencies') && facts.linked === 'placed')
    return ['linkedEntitySuggestsSelection'];
  return [];
}

/** The place within the results: the election and the entity type whose list is shown, and the open details. */
export type ResultsPlace = {
  electionId?: string;
  tab?: string;
  entity?: Intent['entity'];
  /** Several elections have lists and none is asked for: the voter chooses one. */
  pickElection: boolean;
};

/**
 * Decide the place within the results from what the address asks for.
 *
 * An election or an entity type that is not asked for is implied and stays out of the address: the only election with a list, and the election's first entity type. One that is asked for but has no list is dropped, and `corrected` is the intent without it.
 */
export function placeResults(
  intent: Intent,
  { results, data }: VoterFacts
): { place: ResultsPlace; corrected?: Intent } {
  const { electionId, tab, entity } = intent;
  // Before the data is read, nothing is known to be wrong.
  if (data !== 'ready') return { place: { electionId, tab, entity, pickElection: false } };
  const asked = results.find((r) => r.electionId === electionId);
  const list = asked ?? (results.length === 1 ? results[0] : undefined);
  const tabKnown = !!tab && !!list?.tabs.includes(tab);
  const place: ResultsPlace = {
    electionId: list?.electionId,
    tab: tabKnown ? tab : list?.tabs[0],
    entity,
    pickElection: !list && results.length > 1
  };
  // A tab cannot be judged without its election, so it goes with an unknown one.
  const keepTab = tabKnown && (!electionId || !!asked);
  if ((!electionId || asked) && (!tab || keepTab)) return { place };
  return {
    place,
    corrected: { view: 'results', ...(asked && { electionId }), ...(keepTab && { tab }), ...(entity && { entity }) }
  };
}
