/**
 * The live side of the Voter App's view controller in the browser: reads the facts from the voter context and the address, and offers the controller's decisions to the layouts, the menu and the buttons that continue.
 *
 * The loads ask the same controller about what they alone read: the selection an address comes to, and what the address of a step of the selection does.
 */

import { createDataProvider } from '#lib/api/dataProvider.ts';
import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { goto, invalidate } from '$app/navigation';
import { page } from '$app/state';
import { intentOfRoute, routeOfIntent } from './address';
import { availability, placeResults, resolve, steps, suggest } from './controller';
import { QuestionState } from './questionState.svelte';
import { selectionOf, settingsOf } from './readFacts';
import { addressWithoutSelection, SELECTION_DEPENDENCY, selectionOfAddress } from './selectionCookie';
import { isLocatedView, isSelectionView } from './views';
import type { AnyQuestionVariant, EntityType } from '@openvaa/data';
import type { NominationPlace } from '#lib/api/base/dataTypes.ts';
import type { VoterContext } from '#lib/contexts/voter/index.ts';
import type { FlowAvailability } from '#lib/flow/index.ts';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';
import type { Resolution, ResultsPlace, Steps, Suggestion } from './controller';
import type { QuestionFact, ResultsFact, StepFact, VoterFacts } from './facts';
import type { LinkedEntity } from './linkedEntity';
import type { QuestionContext } from './questionState.svelte';
import type { AskableView, ConditionId, Intent, SelectionView } from './views';

/** What is read of a candidate or party that an address names. */
export type LinkedRead = { places: Array<NominationPlace>; name?: string };

/** What the flow reads of the voter context. */
type FlowContext = Pick<
  VoterContext,
  | 'answers'
  | 'answerSaving'
  | 'appSettings'
  | 'bookmarks'
  | 'chosenSelection'
  | 'chooseSelection'
  | 'constituenciesSelectable'
  | 'dataRoot'
  | 'locale'
  | 'nominationCounts'
  | 'electionsSelectable'
  | 'electionsWithNominations'
  | 'getRoute'
  | 'opinionQuestions'
  | 'resultsAvailable'
  | 'selectedElections'
  | 'selectedQuestionBlocks'
  | 'selectedQuestionCategoryIds'
> &
  QuestionContext;

/** The conditions under which a view is no part of the app as the voter meets it. */
const NOT_OFFERED: ReadonlyArray<ConditionId> = ['choiceLeft', 'bookmarksOn', 'comparisonOn', 'nominationsOn'];

/** The conditions only the browser knows, so only it can follow where they lead. */
const BROWSER_FORWARDS: ReadonlyArray<ConditionId> = ['introShown', 'categoryIntrosShown', 'questionChosen'];

/** What can be done to the comparison on the screen. */
export type ComparisonActs = {
  /** Takes one of the saved into the comparison or leaves it out. Answers whether there is such a one. */
  setCompared: (nominationId: string, compared: boolean) => boolean;
  setOrder: (order: QuestionOrder) => void;
};

export class VoterFlow {
  #ctx: FlowContext;

  /** The state of the question view. */
  readonly question: QuestionState;

  constructor(ctx: FlowContext) {
    this.#ctx = ctx;
    this.question = new QuestionState(ctx, this);
  }

  /** Whether the project took this visit. Set by the layout of the located views, which asks. */
  visit = $state<VoterFacts['visit']>();
  /** Whether the questions and nominations of the selection are read. Set by the layout of the located views, which provides them. */
  data = $state<VoterFacts['data']>();

  /** The comparison, while it is on the screen. Set by the screen, which holds who is left out for as long as it is shown. */
  comparison = $state.raw<ComparisonActs>();

  /** What the address asks for; `undefined` for an address that is no view of its own. */
  intent = $derived.by(() => intentOfRoute(page.route.id, page.params));

  #selection = $derived.by((): VoterFacts['selection'] => {
    const ctx = this.#ctx;
    if (!ctx.dataRoot.elections.length) return undefined;
    const { electionId, constituencyId } = ctx.chosenSelection;
    return selectionOf({
      appSettings: ctx.appSettings,
      dataRoot: ctx.dataRoot,
      electionId: [...electionId],
      constituencyId: [...constituencyId]
    });
  });

  /**
   * What asking for a step of the selection does, as far as the browser knows: a step with nothing to choose leads on, and the second step waits for the first. The step's own load decides with the elections on offer.
   */
  #steps = $derived.by((): VoterFacts['steps'] => {
    const selection = this.#selection;
    if (!selection) return undefined;
    const ctx = this.#ctx;
    function step(view: 'elections' | 'constituencies', selectable: boolean): StepFact {
      if (!selectable) return 'done';
      const other = view === 'elections' ? 'constituencies' : 'elections';
      return selection!.first === other && selection![other] === 'needed' ? 'other' : 'show';
    }
    return {
      elections: step('elections', ctx.electionsSelectable),
      constituencies: step('constituencies', !!ctx.constituenciesSelectable)
    };
  });

  #results = $derived.by((): ResultsFact => {
    const ctx = this.#ctx;
    const listed = new Set(ctx.electionsWithNominations.map((e) => e.id));
    return {
      chosen: ctx.chosenSelection.electionId,
      elections: ctx.selectedElections.map(({ id }) => ({
        id,
        listed: listed.has(id),
        tabs: Object.keys(ctx.nominationCounts[id] ?? {}) as Array<EntityType>
      }))
    };
  });

  #placed = $derived.by(() => placeResults(this.intent, this.#results));

  /** The place within the results: the election and the list shown, and the open details. At any other view it is the place the results would open at. */
  get resultsPlace(): ResultsPlace {
    return this.#placed.place;
  }

  facts = $derived.by((): VoterFacts => {
    const ctx = this.#ctx;
    const answers = ctx.answers.answers;
    function fact(question: AnyQuestionVariant): QuestionFact {
      return { id: question.id, categoryId: question.category.id, answered: answers[question.id]?.value != null };
    }
    return {
      settings: settingsOf(ctx.appSettings),
      selection: this.#selection,
      steps: this.#steps,
      visit: this.visit,
      data: this.data,
      savingChosen: !!ctx.answerSaving.choice,
      questions: {
        all: ctx.opinionQuestions.map(fact),
        blocks: ctx.selectedQuestionBlocks.blocks.map((block) => block.map(fact)),
        chosenCategories: ctx.selectedQuestionCategoryIds.length
      },
      results: this.#results,
      resultsAvailable: ctx.resultsAvailable,
      bookmarkCount: ctx.bookmarks.items.length
    };
  });

  /** What the controller shows for the address. An address that is no view of its own is decided as the front page, whose only conditions are those of every view. */
  resolution = $derived.by((): Resolution => resolve(this.facts, this.intent ?? { view: 'home' }));

  /** What the controller shows for a view that needs the selection, whichever it is: the conditions all of them share. */
  located = $derived.by((): Resolution => resolve(this.facts, { view: 'results' }));

  /** The step of the selection shown in place of the asked view, if any. */
  step = $derived.by((): SelectionView | undefined => {
    const { view } = this.resolution;
    return this.intent?.view !== view && isSelectionView(view as AskableView) ? (view as SelectionView) : undefined;
  });

  /** Where the browser must go by itself: the first hop of a forward only the browser can decide, or the corrected address of the results. */
  forward = $derived.by(() => {
    const { unmet, via, view, pending } = this.resolution;
    if (unmet) return BROWSER_FORWARDS.includes(unmet) ? via : undefined;
    return view === 'results' && !pending ? this.#placed.corrected : undefined;
  });

  /** The steps from the view on the screen. A view shown in place of the asked one has none. */
  steps = $derived.by((): Steps => {
    const { intent, resolution } = this;
    if (!intent || resolution.view !== intent.view || resolution.forwarded) return {};
    return steps(this.facts, { ...intent, ...(resolution.questionId && { questionId: resolution.questionId }) });
  });

  #availability = $derived.by(() => new Map(availability(this.facts).map((entry) => [entry.view, entry])));

  /** Whether a view can be opened now, and the condition that closes it. */
  availabilityOf(view: AskableView): FlowAvailability<AskableView, ConditionId> {
    return this.#availability.get(view)!;
  }

  /**
   * A view as a menu lists it.
   * - `offered`: whether the project has the view and there is something to do in it.
   * - `open`: whether it can be opened now. It is closed while asking for it would show a step of the selection in its place.
   */
  menuItem(view: AskableView): { offered: boolean; open: boolean } {
    const { unmet } = this.availabilityOf(view);
    const shown = resolve(this.facts, { view });
    return {
      offered: !unmet || !NOT_OFFERED.includes(unmet),
      open: shown.pending !== 'selection' && (shown.view === view || !isSelectionView(shown.view as AskableView))
    };
  }

  /** What the voter would best do next, the most useful first. */
  suggestions = $derived.by((): Array<Suggestion> => suggest(this.facts));

  /** The address of an intent, with what the present address carries along. That of the results is the one the voter would be led to, so that opening them is one navigation and is counted as one view. */
  href(intent: Intent): string {
    const corrected =
      intent.view === 'results'
        ? placeResults(intent, { chosen: this.#ctx.chosenSelection.electionId, elections: [] }).corrected
        : undefined;
    return this.#ctx.getRoute.current(routeOfIntent(corrected ?? intent));
  }

  /**
   * Keeps the selection an address made earlier names and takes it out of the address. Called after each navigation.
   */
  async keepNamedSelection(): Promise<void> {
    const clean = addressWithoutSelection(page.url);
    if (!clean) return;
    this.#ctx.chooseSelection(selectionOfAddress(page.url));
    await goto(clean, { replace: true, reset: false });
  }

  /**
   * Reads the data of the asked view for a selection that has changed while it is on the screen, or while a step of the selection is shown in its place. Called once the selection is kept. Anywhere else the next navigation reads it.
   */
  async readSelectionAnew(): Promise<void> {
    if (!this.intent || !isLocatedView(this.intent.view)) return;
    const wasStep = this.step;
    await invalidate(SELECTION_DEPENDENCY);
    // The address stays, so what a navigation does for the next view is done here.
    if (!wasStep || this.step === wasStep) return;
    window.scrollTo(0, 0);
    focusNavigationTarget();
  }

  #linked = new Map<string, Promise<LinkedRead>>();
  #dismissed = new Set<string>();

  /**
   * Where a candidate or party that an address names is nominated, and its name. Read once for each; a failed read answers no place and no name.
   */
  readLinked({ type, id }: LinkedEntity): Promise<LinkedRead> {
    const key = `${type}/${id}`;
    let read = this.#linked.get(key);
    if (!read) {
      const { supabaseClient, projectId } = page.data;
      const provider = createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(projectId) });
      read = Promise.all([
        provider.getNominationPlaces({ entityType: type, entityId: id }).catch(() => []),
        provider.getEntityData({ entityType: type, id, locale: this.#ctx.locale }).catch(() => [])
      ]).then(([places, [entity]]) => {
        const { name, firstName, lastName } = (entity ?? {}) as {
          name?: string;
          firstName?: string;
          lastName?: string;
        };
        return { places, name: name || [firstName, lastName].filter(Boolean).join(' ') || undefined };
      });
      this.#linked.set(key, read);
    }
    return read;
  }

  /** Whether the voter closed the notice about a candidate or party. It then stays away on this visit. */
  linkedNoticeDismissed = ({ type, id }: LinkedEntity): boolean => this.#dismissed.has(`${type}/${id}`);
  dismissLinkedNotice = ({ type, id }: LinkedEntity): void => void this.#dismissed.add(`${type}/${id}`);

  /** Goes to an intent. */
  go(intent: Intent, options?: { replace?: boolean; reset?: boolean }): Promise<void> {
    return goto(this.href(intent), options);
  }

  /**
   * Moves within the results: to another election or list, or closes the open details. What is left out stays as the address has it; an election or a list that is only implied is not written into the address, unless the move needs it to be read.
   * @param to - The election, the list (`tab`) or the details (`entity`, `undefined` to close them) to change.
   * @param options - `reset: false` keeps the place on the page and the focus.
   */
  goInResults(to: Pick<Intent, 'electionId' | 'tab' | 'entity'>, options?: { reset?: boolean }): Promise<void> {
    return this.go(this.resultsIntent(to), options);
  }

  /** The intent of a move within the results. See {@link goInResults}. */
  resultsIntent(to: Pick<Intent, 'electionId' | 'tab' | 'entity'>): Intent {
    const asked = this.intent?.view === 'results' ? this.intent : undefined;
    const place = this.resultsPlace;
    const tab = 'tab' in to ? to.tab : asked?.tab;
    const entity = 'entity' in to ? to.entity : asked?.entity;
    // A list or details can only be written after their election.
    const electionId = to.electionId ?? asked?.electionId ?? (tab || entity ? place.electionId : undefined);
    return { view: 'results', ...(electionId && { electionId }), ...(tab && { tab }), ...(entity && { entity }) };
  }
}
