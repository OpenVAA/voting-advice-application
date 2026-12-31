/**
 * The live side of the Voter App's view controller: reads the facts from the voter context and the address, and offers the controller's decisions to the host and the screens.
 */

import { log } from '@openvaa/app-shared';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { createCommandCallers } from '#lib/commands/index.ts';
import { getImpliedConstituencyIds, getImpliedElectionIds, usesSingleConstituencyGroup } from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { browser } from '$app/env';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { intentOfPage, routeOfIntent } from './address';
import { localTransport } from './commandHandlers';
import { availability, notices, placeResults, resolve, steps, suggest } from './controller';
import { createFlowPort } from './port';
import { QuestionState } from './questionState.svelte';
import { GATES } from './views';
import { defineContext } from '../contexts/utils/defineContext';
import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';
import type { NominationCount, NominationPlace } from '#lib/api/base/dataTypes.ts';
import type { VoterAppCommands } from '#lib/commands/voter/index.ts';
import type { VoterContext } from '../contexts/voter';
import type { ChosenSelection } from '../contexts/voter/chosenSelection.svelte';
import type { Availability, NoticeId, Resolution, ResultsPlace, Steps, Suggestion } from './controller';
import type { QuestionFact, SelectionFact, VoterFacts } from './facts';
import type { FlowPort } from './port';
import type { GateId, Intent, LinkedEntity, OpenViewId } from './views';

type SearchParams = Record<string, string | Array<string> | undefined>;

export class VoterFlow {
  #ctx: VoterContext;

  /** Whether the project took this visit. Set by the host's data loader. */
  visit = $state<VoterFacts['visit']>('pending');
  /** The selection whose questions and nominations were last read, and whether the read failed. Set by the host's data loader. */
  loaded = $state.raw<{ key: string; failed: boolean }>();

  /** Whether the project's elections are there to decide the selection from. */
  #base = $derived.by(() => this.#ctx.dataRoot.elections.length > 0);

  /** The elections and constituencies the voter has chosen, or those implied where none are. */
  #selection = $derived.by(() => {
    const { appSettings, dataRoot, chosenSelection } = this.#ctx;
    let electionId = chosenSelection.electionId;
    let constituencyId = chosenSelection.constituencyId;
    const elections: SelectionFact = electionId ? 'chosen' : 'implied';
    const constituencies: SelectionFact = constituencyId ? 'chosen' : 'implied';
    if (this.#base) {
      electionId ??= nonEmpty(
        getImpliedElectionIds({ appSettings, dataRoot, selectedConstituencyIds: constituencyId })
      );
      if (electionId)
        constituencyId ??= nonEmpty(getImpliedConstituencyIds({ dataRoot, selectedElectionIds: electionId }));
    }
    return {
      electionId,
      constituencyId,
      elections: electionId ? elections : ('needed' as const),
      constituencies: constituencyId ? constituencies : ('needed' as const)
    };
  });

  /** The ids of the selection as one value, which changes only when they do. */
  selectionKey = $derived(JSON.stringify([this.#selection.electionId, this.#selection.constituencyId]));

  #intent = $derived(intentOfPage(page));

  /** Where the candidate or party the address names is nominated, and its name. Read by `readLinked`. */
  #linkedPlaces = $state.raw<{ key: string; name?: string; places: Array<NominationPlace> }>();
  /** The named candidate or party as one value; `'null'` when the address names none. */
  #linkedKey = $derived(JSON.stringify(this.#intent?.entity ?? null));
  /** The notice the voter has closed, by the entity it was about. */
  #dismissed = $state<string>();

  #linked = $derived.by<VoterFacts['linked']>(() => {
    const entity = this.#intent?.entity;
    if (!entity) return 'none';
    if (this.loaded?.key === this.selectionKey && !this.loaded.failed && this.#holds(entity)) return 'present';
    const known = this.#linkedPlaces;
    if (known?.key !== this.#linkedKey) return 'checking';
    return known.places.length ? 'placed' : 'missing';
  });

  /** Whether the loaded selection holds the entity. */
  #holds({ type, id }: LinkedEntity): boolean {
    try {
      return !!this.#ctx.dataRoot.getEntity(type as EntityType, id);
    } catch {
      return false;
    }
  }

  #facts = $derived.by<VoterFacts>(() => {
    const ctx = this.#ctx;
    const { appSettings } = ctx;
    const { questions, matching, entities, frontPage, answerSaving } = appSettings;
    const answers = ctx.answers.answers;
    function fact(q: { id: Id; category: { id: Id } }): QuestionFact {
      return { id: q.id, categoryId: q.category.id, answered: answers[q.id]?.value != null };
    }
    return {
      settings: {
        projectClosed: !!appSettings.projectClosed,
        skipIntro: !!frontPage.skipIntro,
        selectionOrder: usesSingleConstituencyGroup({
          appSettings,
          constituencyGroups: ctx.dataRoot.constituencyGroups
        })
          ? 'constituenciesFirst'
          : 'electionsFirst',
        answerSavingPrompt: answerSaving.prompt,
        showQuestionsIntro: !!questions.questionsIntro.show,
        allowCategorySelection: !!questions.questionsIntro.allowCategorySelection,
        showCategoryIntros: !!questions.categoryIntros?.show,
        allowCategorySkip: !!questions.categoryIntros?.allowSkip,
        minimumAnswers: matching.minimumAnswers,
        bookmarks: ctx.voterTools.bookmarks,
        comparison: ctx.voterTools.comparison,
        showAllNominations: !!entities.showAllNominations
      },
      base: this.#base ? 'ready' : 'loading',
      visit: this.visit,
      selection: { elections: this.#selection.elections, constituencies: this.#selection.constituencies },
      data: this.loaded?.key !== this.selectionKey ? 'loading' : this.loaded.failed ? 'error' : 'ready',
      answerSavingChosen: !!ctx.answerSaving.choice,
      questions: {
        all: ctx.opinionQuestions.map(fact),
        selected: ctx.selectedQuestionBlocks.questions.map(fact)
      },
      bookmarkCount: ctx.bookmarks.items.length,
      linked: this.#linked,
      results: ctx.electionsWithNominations.map(({ id }) => ({
        electionId: id,
        tabs: Object.keys(ctx.matches[id] ?? {})
      }))
    };
  });

  #resolution = $derived(this.#intent && resolve(this.#intent, this.#facts));
  #steps = $derived<Steps>(this.#resolution?.kind === 'shown' ? steps(this.#resolution.intent, this.#facts) : {});
  #notices = $derived(this.#resolution ? notices(this.#resolution, this.#facts) : []);
  #resultsPlace = $derived.by(() => {
    const r = this.#resolution;
    return placeResults(r?.view === 'results' ? r.intent : { view: 'results' }, this.#facts).place;
  });
  #availability = $derived(availability(this.#facts));
  #suggestions = $derived(suggest(this.#facts));

  /** The state of the question view. */
  readonly question: QuestionState;
  /** The Voter App's Commands: what a voter can do, called the same way by a button and by a program. */
  readonly commands: VoterAppCommands;
  /** The door for a program that reads and drives the app. */
  readonly port: FlowPort;

  constructor(ctx: VoterContext) {
    this.#ctx = ctx;
    this.question = new QuestionState(ctx, this);
    this.commands = createCommandCallers<VoterAppCommands>(localTransport({ flow: this, ctx }));
    this.port = createFlowPort(this, ctx);
    ctx.resultsPlaceOf = () => this.#resultsPlace;
  }

  get facts(): VoterFacts {
    return this.#facts;
  }
  /** The ids of the selection, chosen or implied, for loading its data. */
  get selection(): { electionId?: Array<Id>; constituencyId?: Array<Id> } {
    return this.#selection;
  }
  /** What the address asks for; `undefined` outside the Voter App's views. */
  get intent(): Intent | undefined {
    return this.#intent;
  }
  get resolution(): Resolution | undefined {
    return this.#resolution;
  }
  /** The steps from the shown view. */
  get steps(): Steps {
    return this.#steps;
  }
  get availability(): Record<OpenViewId, Availability> {
    return this.#availability;
  }
  /** The place within the results, with what the address leaves out filled in. Outside the results, the place the results would open at. */
  get resultsPlace(): ResultsPlace {
    return this.#resultsPlace;
  }
  /** What to tell the voter over the shown view. A notice the voter closed stays away for the same candidate or party. */
  get notices(): Array<NoticeId> {
    return this.#dismissed === this.#linkedKey ? [] : this.#notices;
  }
  /** The candidate or party the address names, with its name and where it is nominated, once read. */
  get linked(): { name?: string; places: Array<NominationPlace> } | undefined {
    return this.#linkedPlaces?.key === this.#linkedKey ? this.#linkedPlaces : undefined;
  }
  dismissNotice = (): void => {
    this.#dismissed = this.#linkedKey;
  };

  /** Read where the candidate or party the address names is nominated, once for each. A failed read leaves it as nominated nowhere. */
  readLinked = async (): Promise<void> => {
    const key = this.#linkedKey;
    const entity = this.#intent?.entity;
    if (!entity || this.#linkedPlaces?.key === key || this.#reading === key) return;
    this.#reading = key;
    const { supabaseClient, projectId } = page.data;
    const provider = createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(projectId) });
    const entityType = entity.type as EntityType;
    const [places, entities] = await Promise.all([
      provider.getNominationPlaces({ entityType, entityId: entity.id }).catch(() => []),
      provider.getEntityData({ entityType, id: entity.id, locale: this.#ctx.locale }).catch(() => [])
    ]);
    const data = entities[0] as { name?: string; firstName?: string; lastName?: string } | undefined;
    const name = data && (data.name || [data.firstName, data.lastName].filter(Boolean).join(' '));
    this.#linkedPlaces = { key, name: name || undefined, places };
  };
  #reading: string | undefined;

  get suggestions(): Array<Suggestion> {
    return this.#suggestions;
  }
  /**
   * Where a screen leads when its work is done: for a screen shown in place of another, the wanted view; otherwise the next step.
   */
  get onward(): Intent {
    const r = this.#resolution;
    if (r?.kind === 'gated') return r.intent;
    return this.#steps.next?.intent ?? { view: 'home' };
  }

  #counts: Promise<Array<NominationCount> | undefined> | undefined;

  /** The confirmed nomination counts the pickers warn from, read once. `undefined` when they cannot be read. */
  nominationCounts = (): Promise<Array<NominationCount> | undefined> => {
    const { supabaseClient, projectId } = page.data;
    this.#counts ??= createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(projectId) })
      .getNominationCounts()
      .catch((e) => {
        log.error('Could not read the nomination counts; the pickers show no warning.', { err: e });
        return undefined;
      });
    return this.#counts;
  };

  /** Whether a condition is met now. */
  met = (gate: GateId): boolean => GATES[gate].met(this.#facts);

  /** The address of a view, keeping the selection the present address holds. */
  href = (intent: Intent, params?: SearchParams): string =>
    this.#ctx.getRoute.current({ ...routeOfIntent(this.#addressable(intent)), ...params });

  /** A list or details within the results can only be written in an address after their election, so an implied one is filled in. */
  #addressable(intent: Intent): Intent {
    if (intent.view !== 'results' || intent.electionId || !(intent.tab || intent.entity)) return intent;
    const { electionId } = placeResults(intent, this.#facts).place;
    return electionId ? { ...intent, electionId } : intent;
  }

  /**
   * Choose elections and constituencies. A picker the voter asked for leads on to the next step. Anywhere else the address stays: a picker shown in place of another view gives way to that view by itself, and a view that is shown reads the new selection.
   */
  choose = async (ids: Parameters<ChosenSelection['choose']>[0]): Promise<void> => {
    const r = this.#resolution;
    const onward = r?.kind === 'shown' && (r.view === 'elections' || r.view === 'constituencies') && this.onward;
    this.#ctx.chosenSelection.choose(ids);
    if (onward) await this.go(onward);
  };

  /** Go to a view. */
  go = (intent: Intent, params?: SearchParams, options?: Parameters<typeof goto>[1]): Promise<void> =>
    goto(this.href(intent, params), options);
}

function nonEmpty(ids: Id | Array<Id> | undefined): Array<Id> | undefined {
  const list = ids == null ? [] : [ids].flat();
  return list.length ? list : undefined;
}

const context = defineContext<VoterFlow>('VoterFlow');

/** The view controller of the Voter App. Call below `initVoterFlow`. */
export function getVoterFlow(): VoterFlow {
  return context.get();
}

/** Create the view controller for the Voter App's layout and everything below it. */
export function initVoterFlow(ctx: VoterContext): VoterFlow {
  const flow = context.init(() => new VoterFlow(ctx));
  // For trying the port by hand and from a browser script, in development only.
  if (browser && import.meta.env.DEV) Object.assign(window, { __voterFlow: flow.port });
  return flow;
}
