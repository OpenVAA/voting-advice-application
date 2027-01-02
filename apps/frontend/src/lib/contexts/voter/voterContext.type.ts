import type { ResolvedResultsPreview, VoterTools } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { AnyQuestionVariant, Constituency, Election, EntityType, QuestionCategory } from '@openvaa/data';
import type { AnswerSavingState } from '#lib/privacy/answerSavingState.svelte.ts';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';
import type { ChosenSelection } from '#lib/voterFlow/selectionCookie.ts';
import type { VoterFlow } from '#lib/voterFlow/voterFlow.svelte.ts';
import type { AppContext } from '../app';
import type { FilterContext } from '../filter/filterContext.type';
import type { QuestionBlocks } from '../utils/questionBlocks';
import type { AnswerState } from './answerState.type';
import type { BookmarkState } from './bookmarkState.type';
import type { FilterTree } from './filters/filterState.svelte';
import type { MatchTree } from './matchState.svelte';
import type { PinnedQuestionState } from './pinnedQuestionState.type';
import type { QuestionWeightState } from './questionWeightState.type';
import type { SavedSelection } from './savedSelectionState.type';

export type VoterContext = AppContext & {
  /**
   * The voters `Answer`s to the `Question`s.
   */
  answers: AnswerState;
  /**
   * The voter's question weights, persisted apart from the answers and validated against the weight options of `matching.questionWeights`. They weight the overall and the category match scores but never count as answers.
   *
   * The state object is a stable reference that may be destructured. Its members `enabled`, `options` and `weights` are reactive getters: read them as `questionWeights.X` and never destructure them from it (CLAUDE.md Context Destructuring Rule).
   */
  questionWeights: QuestionWeightState;
  /**
   * The questions the voter has pinned to the top of the opinions, persisted where the answers are.
   *
   * The state object is a stable reference that may be destructured. Its members `enabled` and `ids` are reactive getters: read them as `pinnedQuestions.X` and never destructure them from it (CLAUDE.md Context Destructuring Rule).
   */
  pinnedQuestions: PinnedQuestionState;
  /**
   * The order the voter has picked for the questions in the opinions of an entity, kept from one entity to the next until the app is left or the voter clears their data.
   *
   * A reactive accessor: read it as `ctx.pickedQuestionOrder` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  pickedQuestionOrder: QuestionOrder;
  /**
   * The entities the voter has bookmarked, persisted where the answers are.
   *
   * The state object is a stable reference that may be destructured. Its members `enabled` and `items` are reactive getters: read them as `bookmarks.X` and never destructure them from it (CLAUDE.md Context Destructuring Rule).
   */
  bookmarks: BookmarkState;
  /**
   * Whether confirming a single-choice or boolean answer moves to the next question: `questions.autoAdvance` when set, otherwise on when weights are off and off when they are on.
   *
   * A reactive accessor: read it as `ctx.autoAdvance` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  autoAdvance: boolean;
  /**
   * Whether `Election`s can be selected.
   */
  electionsSelectable: boolean;
  /**
   * Whether `Constituency`s can be selected.
   */
  constituenciesSelectable: boolean | undefined;
  /**
   * The elections and constituencies the voter chose, kept for the visit, or what an address made earlier names. An empty list is a choice not made or left to be implied. See `#lib/voterFlow/selectionCookie.ts`.
   *
   * A reactive accessor: read it as `ctx.chosenSelection` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  chosenSelection: ChosenSelection;
  /**
   * Keep a selection for the visit. A member left out stays as it is; an empty list forgets it.
   */
  chooseSelection: (selection: Partial<ChosenSelection>) => void;
  /**
   * The elections and constituencies kept with the voter's answers and bookmarks, for when none is chosen on this visit. `undefined` when none are saved or the project no longer has them all.
   *
   * A reactive accessor: read it as `ctx.savedSelection` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  savedSelection: SavedSelection | undefined;
  /**
   * The `Election`s selected by the voter or automatically selected if they can be implied, e.g. when election selection is disabled by the app settings or there is just one election.
   */
  selectedElections: Array<Election>;
  /**
   * The currently-SELECTED election (singular) whose results are being rendered, derived from the `page.params.electionTab` route segment.
   * When the route param is absent and exactly one of `electionsWithNominations` exists, it is that election. It is `undefined` when none or several selected elections have nominations, or when the param names an election not in `selectedElections`.
   *
   * SEMANTIC DISSOCIATION (NAME-DISJOINT): `selectedElections` (existing field above) returns the AVAILABLE array (zero-or-more) sourced from the SEARCH-side `?electionId=…` / `electionId[N]=…` surface; `currentResultsElection` (this field) returns the SELECTED singular sourced from the ROUTE-side `page.params.electionTab` surface. The two keys (`electionId` vs `electionTab`) are literally different identifiers throughout the codebase — they never alias.
   *
   * Read via `ctx.currentResultsElection` per the CLAUDE.md Context Destructuring Rule (Svelte 5) — this is a reactive accessor and MUST NOT be destructured out of the context object (the getter would be invoked ONCE at component-init time and the captured value would not react to subsequent URL changes).
   */
  currentResultsElection: Election | undefined;
  /**
   * The singular `EntityType` implied for the currently active results election. URL-first: when `page.params.entityTab` names a plural (`candidates` / `organizations` / `alliances`) that is available for `currentResultsElection`, the mapped singular wins; otherwise this default-picks the first available entity type of the election. It reads the election's entity types only and computes no matches.
   * Returns `undefined` when there is no active election OR the election has no entity types.
   *
   * This exists to break a route-shape redirect loop: force-filling `/candidates` into the results URL whenever `entityTab` was absent (`+layout.ts` GUARD 2 / GUARD 4 + the leaf coupling-guard + `buildListRoute`) makes those force-fills bounce navigation when consumers re-emit same-shape URLs without the segment. Keeping the implied-tab semantics on voterContext means the URL can carry `entityTab` ONLY when the user has explicitly selected one, and consumers (filterContext, layout.svelte's `activeEntityType`) read the implied value uniformly.
   *
   * Read via `ctx.currentResultsEntityType` per the CLAUDE.md Context Destructuring Rule (Svelte 5) — reactive accessor; MUST NOT be destructured.
   */
  currentResultsEntityType: EntityType | undefined;
  /**
   * The `Constituency`s selected by the user or automatically selected if they can be implied, e.g. when all selected elections have only one constituency.
   */
  selectedConstituencies: Array<Constituency>;
  /**
   * Whether there are enough `Answer`s to compute matches.
   */
  resultsAvailable: boolean;
  /**
   * The resolved `questions.resultsPreview` setting, or `undefined` when the preview is off or its entity type is not one of `results.sections`.
   *
   * A reactive accessor: read it as `ctx.resultsPreview` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  resultsPreview: ResolvedResultsPreview | undefined;
  /**
   * The election whose matches the results preview shows: the first with nominations of the preview's entity type among the election `questions.resultsPreview.electionId` names, `currentResultsElection` and the `selectedElections` in their order. An election the voter has not selected is passed over. `undefined` when the preview is off or no selected election has such nominations. Computes no matches.
   *
   * A reactive accessor: read it as `ctx.resultsPreviewElection` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  resultsPreviewElection: Election | undefined;
  /**
   * The voter's own choice for the results preview in this session: `true` when they opened it, `false` when they closed it, `null` when they have not chosen. `resetVoterData` clears it.
   *
   * A reactive accessor: read it as `ctx.resultsPreviewOpen` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  resultsPreviewOpen: boolean | null;
  /**
   * Store the voter's open (`true`) or closed (`false`) choice for the results preview for the rest of the session.
   *
   * A stable function that may be destructured.
   */
  setResultsPreviewOpen: (open: boolean) => void;
  /**
   * A utility value detailing whether any nominations are available for the selected `Election`s.
   */
  nominationsAvailable: { [selectedElectionId: Id]: boolean };
  /**
   * The number of shown nominations of each selected `Election` and served `EntityType`, after `entities.hideIfMissingAnswers`. A type with no nominations may be absent. Computes no matches.
   *
   * A reactive accessor: read it as `ctx.nominationCounts` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  nominationCounts: { [selectedElectionId: Id]: Partial<Record<EntityType, number>> };
  /**
   * The selected `Election`s that have nominations, in the order of `selectedElections`. Computes no matches.
   *
   * A reactive accessor: read it as `ctx.electionsWithNominations` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  electionsWithNominations: Array<Election>;
  /**
   * The matched `Nomination`s for each `Election` and `EntityType`.
   */
  matches: MatchTree;
  /**
   * The ranked matches of one `Election` and `EntityType`, computing only that list, or `undefined` when the selection has no such section. Below the minimum number of answers, and for organizations, factions and alliances when organization matching is off, the plain nominations.
   *
   * A stable function that may be destructured, but call it inside a tracking scope (`$derived.by`, a template) and never capture its result at component-init.
   */
  getMatches: (electionId: Id, entityType: EntityType) => Array<MaybeWrappedEntityVariant> | undefined;
  /**
   * How many of the opinion `Question`s of one `Election` and `EntityType` the voter has answered: the set whose count the minimum-answers gate of `getMatches` checks. `undefined` when the selection has no such section. Computes no matches.
   *
   * A stable function that may be destructured, but call it inside a tracking scope.
   */
  getMatchAnswerCount: (electionId: Id, entityType: EntityType) => number | undefined;
  /**
   * The opinion `Question`s of one `Election` and `EntityType`, without the hidden ones, whichever categories the voter chose. Empty when the selection has no such section.
   *
   * A stable function that may be destructured, but call it inside a tracking scope.
   */
  getOpinionQuestions: (electionId: Id, entityType: EntityType) => Array<AnyQuestionVariant>;
  /**
   * The currently active `EntityFilter`s for each `Election` and `EntityType`.
   */
  entityFilters: FilterTree;
  /**
   * The scoped `FilterContext` for the current (`electionId`, `entityTab`) tuple.
   * Bundled through voterContext for ergonomic consumption from the voter flow UI; also directly accessible via `getFilterContext()` for the future LLM chat integration. Same Symbol-keyed instance both ways.
   */
  filterContext: FilterContext;
  /**
   * The matching `QuestionCategory`s applicable to the current `Election`s and `Constituency`s.
   * NB. When accessing the `Question`s in the categories, use the `getApplicableQuestions({election, constituency})` method.
   */
  opinionQuestionCategories: Array<QuestionCategory>;
  /**
   * The matching `Question`s applicable to the current `Election`s and `Constituency`s.
   */
  opinionQuestions: Array<AnyQuestionVariant>;
  /**
   * The `Id`s of the opinion `QuestionCategory`s the user has selected for answering, among those that apply now. All of them until the user deselects some, and kept as the answers are. Setting it does nothing while the project does not let the user choose.
   */
  selectedQuestionCategoryIds: Array<Id>;
  /**
   * The first question id if not the default one. This may be set by a query parameter on the `.../[questionId]/` route.
   */
  firstQuestionId: Id | null;
  /**
   * The `Question`s in the selected `QuestionCategory`s as well as some utility methods.
   */
  selectedQuestionBlocks: QuestionBlocks;
  /**
   * Where the voter's answers are kept, and the voter's choice of it. A stable reference with reactive members.
   */
  answerSaving: AnswerSavingState;
  /**
   * What the voter can do besides answering the questions on their pages, from the app settings.
   */
  readonly voterTools: VoterTools;
  /**
   * Clear the voter's data. What is cleared and what stays is in `VOTER_DATA` of `#lib/privacy`.
   * @param options.keepBookmarks - Whether the bookmarks stay, with the elections and constituencies they were made for. @default false
   */
  resetVoterData: (options?: { keepBookmarks?: boolean }) => void;
  /**
   * The browser's side of the Voter App's view controller: what is shown for the address, the steps from it, and what else can be opened.
   */
  readonly flow: VoterFlow;
};
