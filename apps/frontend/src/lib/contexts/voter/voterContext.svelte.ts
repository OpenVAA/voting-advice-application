import {
  getCustomData,
  getQuestionWeightOptions,
  log,
  resolveAutoAdvance,
  resolveResultsPreview,
  resolveVoterTools
} from '@openvaa/app-shared';
import { MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { untrack } from 'svelte';
import { answerSavingState } from '#lib/privacy/answerSavingState.svelte.ts';
import { voterDataState } from '#lib/privacy/voterDataState.svelte.ts';
import { getImpliedConstituencyIds, getImpliedElectionIds } from '#lib/routes/index.ts';
import { toDistanceMetric } from '#lib/utils/matching/index.ts';
import { QUESTION_ORDER } from '#lib/utils/questions/index.ts';
import {
  decodeSelection,
  encodeSelection,
  NO_SELECTION,
  readSelectionCookie,
  selectionInForce,
  writeSelectionCookie
} from '#lib/voterFlow/selectionCookie.ts';
import { VoterFlow } from '#lib/voterFlow/voterFlow.svelte.ts';
import { browser } from '$app/env';
import { invalidateAll } from '$app/navigation';
import { page } from '$app/state';
import { answerState } from './answerState.svelte';
import { bookmarkState } from './bookmarkState.svelte';
import { categorySelectionState } from './categorySelectionState.svelte';
import { countAnswers } from './countAnswers';
import { electionDatesOf } from './electionDatesOf';
import { filterState } from './filters/filterState.svelte';
import { matchState } from './matchState.svelte';
import {
  currentResultsElectionOf,
  nominationAndQuestionState,
  nominationCountsOf,
  reportUnknownPreviewElection,
  resultsPreviewElectionOf
} from './nominationAndQuestionState.svelte';
import { pinnedQuestionState } from './pinnedQuestionState.svelte';
import { questionWeightState } from './questionWeightState.svelte';
import { resolveResultsEntityType } from './resultsEntityType';
import { savedSelectionState } from './savedSelectionState.svelte';
import { getAppContext } from '../../contexts/app';
import { getFilterContext, initFilterContext } from '../filter';
import { defineContext } from '../utils/defineContext';
import { inheritContextMembers } from '../utils/inheritContextMembers';
import { toQuestionBlocks } from '../utils/questionBlocks';
import { rollUpQuestionCategories } from '../utils/questionRollup';
import { sameRefs } from '../utils/sameRefs';
import type { Id } from '@openvaa/core';
import type { Answers, AnyQuestionVariant, Constituency, Election, EntityType, QuestionCategory } from '@openvaa/data';
import type { AnswerSavingState } from '#lib/privacy/answerSavingState.svelte.ts';
import type { Frozen } from '#lib/utils/freeze.ts';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';
import type { ChosenSelection } from '#lib/voterFlow/selectionCookie.ts';
import type { AppContext } from '../app';
import type { QuestionBlocks } from '../utils/questionBlocks';
import type { Bookmark } from './bookmarkState.type';
import type { MatchState } from './matchState.svelte';
import type { StoredWeights } from './questionWeightState.svelte';
import type { SelectionIds } from './savedSelectionState.type';
import type { VoterContext } from './voterContext.type';

const context = defineContext<VoterContext>('Voter');

/**
 * The voter context: an orchestrator that inherits the app context and adds the voter's selections, questions, answers, matches and filters. `initVoterContext()` constructs it at component init.
 *
 * Its own members are prototype getters, so consumers must not spread it. The inherited app context members are forwarded onto the instance by `inheritContextMembers`, which keeps their reactive accessors live.
 *
 * Field initializers run in declaration order, so each field is declared after the fields it reads. The `$effect` blocks run in the constructor, which is legal because the context is constructed during component init, an effect context.
 *
 * @internal Test seam; use `initVoterContext()`. Constructing it directly bypasses the double-init guard, throws `effect_orphan` outside a component `<script>` or `$effect.root`, and installs the `initFilterContext` side effects without the single-init protection.
 * @throws When constructed outside a Svelte effect context (effect_orphan).
 * @throws When `initFilterContext` has already been called (double-init guard).
 */
export class VoterContextProvider implements VoterContext {
  ////////////////////////////////////////////////////////////
  // Private $state backings + persisted/param handles
  ////////////////////////////////////////////////////////////

  // `$state` mirrors written by `$effect` blocks in the constructor. A lookup that throws during navigation clears the mirror inside the effect instead of throwing from a derivation.
  #selectedElections = $state<Array<Election>>([]);
  #selectedConstituencies = $state<Array<Constituency>>([]);

  // `$state` mirrors written by one `$effect` in the constructor from the shared question rollup.
  #opinionQuestionCategories = $state<Array<QuestionCategory>>([]);
  #opinionQuestions = $state<Array<AnyQuestionVariant>>([]);
  #selectedQuestionBlocks = $state<QuestionBlocks>(toQuestionBlocks([]));

  // The selection in force: the one kept for the visit, or what an address made earlier names. The cookie is read anew after every navigation, because a load may have kept a selection on the way, and when `chooseSelection` bumps the version.
  #selectionVersion = $state(0);
  #selectionKey = $derived.by(() => {
    void this.#selectionVersion;
    return encodeSelection(selectionInForce(page.url, browser ? readSelectionCookie() : page.data.voterSelection));
  });
  // Derived from a string, so that a navigation that leaves the selection as it is wakes no reader of it.
  #chosenSelection = $derived<ChosenSelection>(decodeSelection(this.#selectionKey));
  #electionId = {
    value: (): Array<Id> => this.#chosenSelection.electionId as Array<Id>
  };
  #constituencyId = {
    value: (): Array<Id> => this.#chosenSelection.constituencyId as Array<Id>
  };

  ////////////////////////////////////////////////////////////
  // The app context and its stable references, declared before the producers and projections below that read them.
  ////////////////////////////////////////////////////////////

  #appContext = getAppContext();

  // The app context's reactive accessors, re-read on every access. They are private getters rather than fields because a field initializer would capture the value once at construction.
  get #appSettings(): AppContext['appSettings'] {
    return this.#appContext.appSettings;
  }
  get #locale(): AppContext['locale'] {
    return this.#appContext.locale;
  }
  get #dataRoot(): AppContext['dataRoot'] {
    return this.#appContext.dataRoot;
  }
  #t = this.#appContext.t;

  // The metric's name as a primitive, so a settings change that keeps the same metric leaves `#algorithm` and every match cell as they are.
  #distanceMetricName = $derived(this.#appSettings.matching.distanceMetric);

  /**
   * The matching algorithm `#matches` reads through a getter, built with the `matching.distanceMetric` setting. A change of metric recomputes the match cells that have been read.
   */
  #algorithm = $derived(
    new MatchingAlgorithm({
      distanceMetric: toDistanceMetric(this.#distanceMetricName),
      missingValueOptions: {
        method: MISSING_VALUE_METHOD.RelativeMaximum
      }
    })
  );

  ////////////////////////////////////////////////////////////
  // Sub-state producers. Their arguments are thunks, evaluated on first read, so they may reference fields declared later.
  ////////////////////////////////////////////////////////////

  #voterTools = $derived(resolveVoterTools(this.#appSettings));

  #answerSaving = answerSavingState({
    settings: () => this.#appSettings.answerSaving,
    // Read from the page's data, because the data root holds the elections only once this context exists.
    electionDates: () => electionDatesOf(page.data.electionData),
    isClosed: () => this.#appSettings.projectClosed === true,
    track: this.#appContext.track
  });

  #voterData = voterDataState(this.#answerSaving);

  #firstQuestionId = this.#voterData.handle('firstQuestionId', null as Id | null);
  #resultsPreviewOpen = this.#voterData.handle('resultsPreviewOpen', null as boolean | null);
  #pickedQuestionOrder = this.#voterData.handle<QuestionOrder>('pickedQuestionOrder', QUESTION_ORDER.Category);

  #answers = answerState({
    track: this.#appContext.track,
    store: this.#voterData.handle('answers', Object.freeze({}) as Frozen<Answers>)
  });

  #questionWeights = questionWeightState({
    track: this.#appContext.track,
    options: () => getQuestionWeightOptions(this.#appSettings.matching.questionWeights),
    store: this.#voterData.handle('questionWeights', Object.freeze({}) as StoredWeights)
  });

  #pinnedQuestions = pinnedQuestionState({
    track: this.#appContext.track,
    isEnabled: () => this.#voterTools.pinning,
    store: this.#voterData.handle('pinnedQuestions', Object.freeze([]) as ReadonlyArray<Id>)
  });

  #categorySelection = categorySelectionState({
    applicable: () => this.#opinionQuestionCategories.map((c) => c.id),
    isEnabled: () => {
      const { allowCategorySelection, show } = this.#appSettings.questions.questionsIntro;
      return !!(show && allowCategorySelection);
    },
    store: this.#voterData.handle('deselectedCategories', Object.freeze([]) as ReadonlyArray<Id>)
  });

  #savedSelection = savedSelectionState({
    dataRoot: () => this.#dataRoot,
    store: this.#voterData.handle('selection', null as SelectionIds | null)
  });

  #hasAnswers = $derived(Object.keys(this.#answers.answers).length > 0);

  #bookmarks = bookmarkState({
    track: this.#appContext.track,
    isEnabled: () => this.#voterTools.bookmarks,
    store: this.#voterData.handle('bookmarks', Object.freeze([]) as ReadonlyArray<Bookmark>)
  });

  // Matching and filtering depend on the available nominations and questions, for which we use a utility store
  #nominationsAndQuestions = nominationAndQuestionState({
    constituencies: () => this.#selectedConstituencies,
    dataRoot: () => this.#dataRoot,
    elections: () => this.#selectedElections,
    entityTypes: () => this.#entityTypes,
    hideIfMissingAnswers: () => this.#hideIfMissingAnswers
  });

  #matches: MatchState = matchState({
    algorithm: () => this.#algorithm,
    answers: this.#answers,
    nominationsAndQuestions: () => this.#nominationsAndQuestions.value,
    minAnswers: () => this.#minAnswers,
    calcSubmatches: () => this.#calcSubmatches,
    organizationMatchingMethod: () => this.#organizationMatchingMethod,
    questionWeights: () => this.#questionWeights.weights
  });

  #entityFilters = filterState({
    nominationsAndQuestions: () => this.#nominationsAndQuestions.value,
    locale: () => this.#locale,
    t: () => this.#t
  });

  ////////////////////////////////////////////////////////////
  // `$derived` projections, read through the prototype getters below. Their bodies are evaluated on first read, so they may reference fields declared later, such as `#matches`.
  ////////////////////////////////////////////////////////////

  // Stores related to selection pages
  #electionsSelectable = $derived(
    !this.#appSettings.elections.disallowSelection && this.#dataRoot.elections?.length !== 1
  );

  #autoAdvance = $derived(
    resolveAutoAdvance({
      autoAdvance: this.#appSettings.questions.autoAdvance,
      questionWeights: this.#appSettings.matching.questionWeights
    })
  );

  // `undefined` also when the preview's entity type is not a results section, as no match cell exists for it.
  #resultsPreview = $derived.by(() => {
    const resolved = resolveResultsPreview({
      resultsPreview: this.#appSettings.questions.resultsPreview,
      minimumAnswers: this.#appSettings.matching.minimumAnswers
    });
    return resolved && this.#appSettings.results.sections.includes(resolved.entityType) ? resolved : undefined;
  });

  #constituenciesSelectable = $derived(this.#dataRoot.elections?.some((e) => !e.singleConstituency));

  ////////////////////////////////////////////////////////////
  // currentResultsElection
  ////////////////////////////////////////////////////////////
  //
  // The election whose results page is rendered, from the route segment `page.params.electionTab`. It is distinct from `selectedElections`, the elections available to the voter, which come from the `electionId` search param.
  //
  // A `$derived.by` suffices here, unlike the `selectedElections` mirror: it only looks the tab up in the already-resolved `selectedElections`, so nothing can throw during navigation.
  //
  // Resolution:
  //   1. The route segment is present and found in `selectedElections`: that election.
  //   2. The route segment is absent and exactly one selected election has nominations: that election.
  //   3. Otherwise `undefined`. When the segment is stale, `(voters)/(located)/results/[[electionTab]]/+layout.ts` normally redirects first; this covers late updates.
  #currentResultsElection = $derived.by<Election | undefined>(() =>
    currentResultsElectionOf({
      tab: page.params.electionTab,
      selectedElections: this.#selectedElections,
      electionsWithNominations: this.#electionsWithNominations
    })
  );

  #resultsAvailable = $derived.by(() => {
    const settings = this.#appSettings;
    const questions = this.#opinionQuestions;
    const currentAnswers = this.#answers.answers;
    // For results to be available, we need at least the specified number of answers for each election
    if (this.#selectedElections.length === 0) return false;
    return this.#selectedElections.every((e) => {
      const applicableQuestions = questions.filter((q) => q.appliesTo({ elections: e }));
      return (
        countAnswers({ answers: currentAnswers, questions: applicableQuestions }) >= settings.matching.minimumAnswers
      );
    });
  });

  /** The types of entities we show in results */
  #entityTypes = $derived(this.#appSettings.results.sections);

  /** The entity types to hide if missing opinion answers */
  #hideIfMissingAnswers = $derived(this.#appSettings.entities.hideIfMissingAnswers);

  /** The shown nominations of each selected election and entity type, read from the nomination tree without computing matches. */
  #nominationCounts = $derived(nominationCountsOf(this.#nominationsAndQuestions.value));

  #nominationsAvailable = $derived(
    Object.fromEntries(
      Object.entries(this.#nominationCounts).map(([id, counts]) => [id, Object.values(counts).some((n) => n > 0)])
    )
  );

  /** The selected elections that have nominations, in the order of `selectedElections`. */
  #electionsWithNominations = $derived(this.#selectedElections.filter((e) => this.#nominationsAvailable[e.id]));

  /** The election whose matches the results preview shows, or `undefined` while the preview is off or no selected election has nominations of its entity type. */
  #resultsPreviewElection = $derived.by<Election | undefined>(() => {
    const preview = this.#resultsPreview;
    if (!preview) return undefined;
    const { electionId, entityType } = preview;
    reportUnknownPreviewElection({ electionId, elections: this.#dataRoot.elections });
    return resultsPreviewElectionOf({
      electionId,
      currentElection: this.#currentResultsElection,
      selectedElections: this.#selectedElections,
      counts: this.#nominationCounts,
      entityType
    });
  });

  #minAnswers = $derived(this.#appSettings.matching.minimumAnswers);

  /** Get the entityTypes whose cardContents include `submatches` */
  #calcSubmatches = $derived.by(() =>
    Object.entries(this.#appSettings.results.cardContents)
      .filter(([, value]) => value?.includes('submatches'))
      .map(([type]) => type as EntityType)
  );

  /** The method with which organizations, factions and alliances are matched. */
  #organizationMatchingMethod = $derived(this.#appSettings.matching.organizationMatching);

  // The entity type shown for `currentResultsElection`: the type named by `page.params.entityTab` when the election has it, otherwise the election's first type. `undefined` when there is no election or it has no entity types. It reads the election's entity types only, so it never computes matches.
  //
  // It lives here rather than in the route layout so the URL need not carry `entityTab`: filling it in would redirect `/results/{e}` to `/results/{e}/candidates`, which loops with consumers that emit URLs of the same shape. `filterContext` resolves its scope from this value for the same reason.
  //
  // Read it as `ctx.currentResultsEntityType`; never destructure it (CLAUDE.md, Context Destructuring Rule).
  #currentResultsEntityType = $derived.by<EntityType | undefined>(() => {
    if (!this.#currentResultsElection) return undefined;
    return resolveResultsEntityType({
      availableTypes: this.#matches.entityTypes(this.#currentResultsElection.id),
      entityTab: page.params.entityTab
    });
  });

  ////////////////////////////////////////////////////////////
  // Inherited app context members, declared for `implements VoterContext` and installed by `inheritContextMembers` in the constructor, hence the definite-assignment `!`.
  ////////////////////////////////////////////////////////////

  // The browser's side of the view controller. It reads this context when asked, not when built.
  #flow = new VoterFlow(this);

  readonly appType!: AppContext['appType'];
  readonly appSettings!: AppContext['appSettings'];
  readonly appCustomization!: AppContext['appCustomization'];
  readonly openFeedbackModal!: AppContext['openFeedbackModal'];
  readonly openSupportModal!: AppContext['openSupportModal'];
  readonly locale!: AppContext['locale'];
  readonly locales!: AppContext['locales'];
  readonly getRoute!: AppContext['getRoute'];
  readonly surveyLink!: AppContext['surveyLink'];
  readonly research!: AppContext['research'];
  readonly applyResearchParams!: AppContext['applyResearchParams'];
  readonly userPreferences!: AppContext['userPreferences'];
  readonly t!: AppContext['t'];
  readonly translate!: AppContext['translate'];
  readonly dataRoot!: AppContext['dataRoot'];
  readonly setDataRoot!: AppContext['setDataRoot'];
  readonly startPageview!: AppContext['startPageview'];
  readonly track!: AppContext['track'];
  readonly submitAllEvents!: AppContext['submitAllEvents'];
  readonly resetAllEvents!: AppContext['resetAllEvents'];
  readonly setPageVisible!: AppContext['setPageVisible'];
  readonly analyticsPolicy!: AppContext['analyticsPolicy'];
  readonly sendFeedback!: AppContext['sendFeedback'];
  readonly fileSupportTicket!: AppContext['fileSupportTicket'];
  readonly setDataConsent!: AppContext['setDataConsent'];
  readonly setFeedbackStatus!: AppContext['setFeedbackStatus'];
  readonly setSurveyStatus!: AppContext['setSurveyStatus'];
  readonly startFeedbackPopupCountdown!: AppContext['startFeedbackPopupCountdown'];
  readonly startSurveyPopupCountdown!: AppContext['startSurveyPopupCountdown'];
  readonly popupQueue!: AppContext['popupQueue'];

  constructor() {
    ////////////////////////////////////////////////////////////
    // Inheritance from other Contexts
    ////////////////////////////////////////////////////////////
    //
    // `inheritContextMembers` forwards the app context's reactive accessors (`appSettings`, `dataRoot`) as live accessors, where `Object.assign` would copy their construction-time values.
    inheritContextMembers(this, this.#appContext);

    ////////////////////////////////////////////////////////////
    // Elections and Constituencies push-based $state mirrors
    ////////////////////////////////////////////////////////////

    $effect(() => {
      const dr = this.#dataRoot;
      const settings = this.#appSettings;
      const electionId = this.#electionId.value();
      const constituencyId = this.#constituencyId.value();
      if (!dr.elections.length) {
        if (this.#selectedElections.length !== 0) this.#selectedElections = [];
        return;
      }
      const ids = electionId?.length
        ? electionId
        : getImpliedElectionIds({
            appSettings: settings,
            dataRoot: dr,
            selectedConstituencyIds: constituencyId
          });
      if (!ids?.length) {
        if (this.#selectedElections.length !== 0) this.#selectedElections = [];
        return;
      }
      try {
        const next = ids.map((id) => dr.getElection(id));
        // Every URL change yields fresh param arrays, so keep the current array when it holds the same elections: a new one would wake every reader and rebuild the filter groups, dropping their active rules.
        if (!sameRefs(next, this.#selectedElections)) this.#selectedElections = next;
      } catch (e) {
        // The lookup throws transiently during navigation, when the new params arrive before the loader has provided their data. A `goto` from here would race the navigation, so clear the mirror and leave any redirect to the route's `+page.ts` / `+layout.ts`.
        log.error(`[selectedElections] Error fetching election: ${e}`);
        if (this.#selectedElections.length !== 0) this.#selectedElections = [];
      }
    });

    $effect(() => {
      const dr = this.#dataRoot;
      const constituencyId = this.#constituencyId.value();
      const electionId = this.#electionId.value();
      if (!dr.constituencies.length) {
        if (this.#selectedConstituencies.length !== 0) this.#selectedConstituencies = [];
        return;
      }
      const ids = constituencyId?.length
        ? constituencyId
        : getImpliedConstituencyIds({
            dataRoot: dr,
            selectedElectionIds: electionId
          });
      if (!ids?.length) {
        if (this.#selectedConstituencies.length !== 0) this.#selectedConstituencies = [];
        return;
      }
      try {
        const next = ids.map((id) => dr.getConstituency(id));
        if (!sameRefs(next, this.#selectedConstituencies)) this.#selectedConstituencies = next;
      } catch (e) {
        // Transient during navigation, as for the elections: clear the mirror and leave any redirect to the route.
        log.error(`[selectedConstituencies] Error fetching constituency: ${e}`);
        if (this.#selectedConstituencies.length !== 0) this.#selectedConstituencies = [];
      }
    });

    // The choice is saved only with answers or bookmarks, so a voter who has neither leaves nothing behind. An address that names no choice, such as the front page's on a later visit, keeps what is saved.
    $effect(() => {
      const electionId = this.#electionId.value();
      const constituencyId = this.#constituencyId.value();
      if (!this.#hasAnswers && !this.#bookmarks.items.length) return;
      if (!this.#selectedElections.length || !this.#selectedConstituencies.length) return;
      if (electionId.length || constituencyId.length)
        untrack(() => this.#savedSelection.save({ electionId, constituencyId }));
    });

    ////////////////////////////////////////////////////////////
    // Questions and QuestionCategories
    ////////////////////////////////////////////////////////////

    // Single $effect computes the entire question chain whenever upstream state (selectedElections / selectedConstituencies / dataRoot) changes.
    $effect(() => {
      const dr = this.#dataRoot;
      const elections = this.#selectedElections;
      const constituencies = this.#selectedConstituencies;
      // Pass `dr`, read inside this effect's tracking scope, by value: a `$derived` alias or a thunk goes stale on cold entry (see `../utils/questionRollup`).
      // The voter app hides questions marked `hidden`; the rollup applies the predicate to both info and opinion questions.
      const { opinionCategories: nextOpinionCats, opinionQuestions: nextOpinionQuestions } = rollUpQuestionCategories({
        dataRoot: dr,
        elections,
        constituencies,
        questionFilter: (q) => !getCustomData(q).hidden
      });

      this.#opinionQuestionCategories = nextOpinionCats;
      this.#opinionQuestions = nextOpinionQuestions;
    });

    // Question blocks: the applicable questions of the selected categories, or of all of them when none is selected. When `firstQuestionId` is set, its block moves first and the question moves to the front of that block.
    $effect(() => {
      const firstId = this.#firstQuestionId.current;
      const allOpinionCats = this.#opinionQuestionCategories;
      const categoryIds = this.#categorySelection.selected;
      const elections = this.#selectedElections;
      const constituencies = this.#selectedConstituencies;

      const filteredCats = categoryIds.length
        ? allOpinionCats.filter((c) => categoryIds.includes(c.id))
        : allOpinionCats;
      let blocks = filteredCats
        .map((c) => c.getApplicableQuestions({ elections, constituencies }))
        .filter((b) => b.length > 0);

      if (firstId) {
        const indexOfBlock = blocks.findIndex((b) => b.find((q) => q.id === firstId));
        if (indexOfBlock === -1) {
          log.debug(`Bypassing invalid first question id: ${firstId}.`);
        } else {
          const block = blocks[indexOfBlock];
          const indexInBlock = block.findIndex((q) => q.id === firstId);
          const newFirstBlock = [block.splice(indexInBlock, 1)[0], ...block];
          blocks.splice(indexOfBlock, 1);
          blocks = [newFirstBlock, ...blocks];
        }
      }

      this.#selectedQuestionBlocks = toQuestionBlocks(blocks);
    });

    ////////////////////////////////////////////////////////////
    // Initialize the dedicated filterContext
    ////////////////////////////////////////////////////////////

    // The filter context reads the filter tree and the current entity type through these thunks, so it resolves its scope without `entityTab` in the URL. `initFilterContext` throws a 500 when called a second time.
    initFilterContext({
      entityFilters: () => this.#entityFilters.value,
      currentEntityType: () => this.#currentResultsEntityType,
      currentElectionId: () => this.#chosenSelection.electionId[0]
    });

    this.#voterData.add('chosenSelection', () => this.chooseSelection(NO_SELECTION));

    // A kept selection that names an election or a constituency the project does not hold, such as one kept before it was removed, is forgotten, and the loads read again.
    $effect(() => {
      const dr = this.#dataRoot;
      if (!browser || !dr.elections.length || !dr.constituencies.length) return;
      void this.#chosenSelection;
      const kept = selectionInForce({ search: '' }, readSelectionCookie());
      const unknown =
        kept.electionId.some((id) => !dr.elections.some((e) => e.id === id)) ||
        kept.constituencyId.some((id) => !dr.constituencies.some((c) => c.id === id));
      if (!unknown) return;
      untrack(() => this.chooseSelection(NO_SELECTION));
      void invalidateAll();
    });

    this.#voterData.add('resultFilters', () => {
      for (const byType of Object.values(this.#entityFilters.value))
        for (const group of Object.values(byType)) group?.reset();
    });
  }

  ////////////////////////////////////////////////////////////
  // Resetting voter data (arrow field — survives detach as onclick)
  ////////////////////////////////////////////////////////////

  chooseSelection = (selection: Partial<ChosenSelection>): void => {
    writeSelectionCookie({ ...untrack(() => this.#chosenSelection), ...selection });
    this.#selectionVersion++;
  };

  resetVoterData = ({ keepBookmarks = false }: { keepBookmarks?: boolean } = {}): void => {
    const numBookmarks = this.#bookmarks.items.length;
    this.#answers.reset();
    this.#voterData.clear({ keepBookmarks: keepBookmarks && numBookmarks > 0 });
    if (numBookmarks && !keepBookmarks) this.#appContext.track('bookmarks_clear', { numBookmarks });
  };

  ////////////////////////////////////////////////////////////
  // Single-cell match reads (arrow fields — stable when destructured)
  ////////////////////////////////////////////////////////////

  getMatches = (electionId: Id, entityType: EntityType): Array<MaybeWrappedEntityVariant> | undefined =>
    this.#matches.get(electionId, entityType);

  getMatchAnswerCount = (electionId: Id, entityType: EntityType): number | undefined =>
    this.#matches.answerCount(electionId, entityType);

  getOpinionQuestions = (electionId: Id, entityType: EntityType): Array<AnyQuestionVariant> =>
    (this.#nominationsAndQuestions.value[electionId]?.[entityType]?.opinionQuestions ?? []).filter(
      (q) => !getCustomData(q).hidden
    );

  setResultsPreviewOpen = (open: boolean): void => this.#resultsPreviewOpen.set(open);

  ////////////////////////////////////////////////////////////
  // Surface members (prototype accessors)
  ////////////////////////////////////////////////////////////

  get answers() {
    return this.#answers;
  }
  get answerSaving(): AnswerSavingState {
    return this.#answerSaving;
  }
  get autoAdvance() {
    return this.#autoAdvance;
  }
  get constituenciesSelectable() {
    return this.#constituenciesSelectable;
  }
  get currentResultsElection() {
    return this.#currentResultsElection;
  }
  get currentResultsEntityType() {
    return this.#currentResultsEntityType;
  }
  get electionsSelectable() {
    return this.#electionsSelectable;
  }
  get bookmarks() {
    return this.#bookmarks;
  }
  get electionsWithNominations() {
    return this.#electionsWithNominations;
  }
  get entityFilters() {
    return this.#entityFilters.value;
  }
  /**
   * The filter context, read through `getFilterContext()` on every access, so this exposes the same instance without capturing it at construction.
   */
  get filterContext() {
    return getFilterContext();
  }
  get firstQuestionId() {
    return this.#firstQuestionId.current;
  }
  set firstQuestionId(v) {
    this.#firstQuestionId.set(v);
  }
  get matches() {
    return this.#matches.value;
  }
  get nominationCounts() {
    return this.#nominationCounts;
  }
  get nominationsAvailable() {
    return this.#nominationsAvailable;
  }
  get opinionQuestionCategories() {
    return this.#opinionQuestionCategories;
  }
  get opinionQuestions() {
    return this.#opinionQuestions;
  }
  get pinnedQuestions() {
    return this.#pinnedQuestions;
  }

  get questionWeights() {
    return this.#questionWeights;
  }
  get resultsPreview() {
    return this.#resultsPreview;
  }
  get resultsPreviewElection() {
    return this.#resultsPreviewElection;
  }
  get pickedQuestionOrder() {
    return this.#pickedQuestionOrder.current;
  }
  set pickedQuestionOrder(v) {
    this.#pickedQuestionOrder.set(v);
  }
  get resultsPreviewOpen() {
    return this.#resultsPreviewOpen.current;
  }
  get resultsAvailable() {
    return this.#resultsAvailable;
  }
  get chosenSelection() {
    return this.#chosenSelection;
  }
  get savedSelection() {
    return this.#savedSelection.current;
  }
  get selectedConstituencies() {
    return this.#selectedConstituencies;
  }
  get selectedElections() {
    return this.#selectedElections;
  }
  get selectedQuestionBlocks() {
    return this.#selectedQuestionBlocks;
  }
  get selectedQuestionCategoryIds() {
    return this.#categorySelection.selected;
  }
  set selectedQuestionCategoryIds(v) {
    this.#categorySelection.select(v);
  }
  get voterTools() {
    return this.#voterTools;
  }
  get flow() {
    return this.#flow;
  }
}

export function getVoterContext(): VoterContext {
  return context.get();
}

/**
 * Initialize and return the context. This must be called before `getVoterContext()` and cannot be called twice.
 * @returns The context object
 */
export function initVoterContext(): VoterContext {
  return context.init(() => new VoterContextProvider());
}
