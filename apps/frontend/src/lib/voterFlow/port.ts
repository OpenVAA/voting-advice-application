/**
 * The door for a program that reads and drives the Voter App: a chat assistant, a test, a guided tour. It answers in plain data, and can reach nothing the voter cannot.
 */

import {
  isChoiceQuestion,
  isMultipleChoiceCategoricalQuestion,
  isNumberQuestion,
  isPreferenceOrderQuestion
} from '@openvaa/data';
import { isEnumeratedFilter, isMissing } from '@openvaa/filters';
import { z } from 'zod';
import { APP_COMMANDS } from '#lib/commands/app/index.ts';
import { VOTER_APP_COMMANDS } from '#lib/commands/voter/index.ts';
import { unwrapEntity } from '#lib/utils/entities.ts';
import { filterRulesOf } from '#lib/utils/filterRules.ts';
import { answersNeeded } from './facts';
import { CONDITION_NOTES, explain, VIEW_NOTES } from './notes';
import { ASKABLE_VIEWS } from './views';
import type { Id } from '@openvaa/core';
import type { AnyEntityVariant, EntityType } from '@openvaa/data';
import type { CommandDefinition, CommandEffect } from '#lib/commands/index.ts';
import type { VoterAppCommands } from '#lib/commands/voter/index.ts';
import type { Bookmark, VoterContext } from '#lib/contexts/voter/index.ts';
import type { FilterRules } from '#lib/utils/filterRules.ts';
import type { ResultsPlace, Steps, Suggestion } from './controller';
import type { AskableView, ConditionId, Intent, VoterView } from './views';

/** How many of a list `describe` gives, from the top. */
const LISTED = 20;

type Named = { id: Id; name: string };

/** One of the candidates or parties of a list. `nominationId` and `constituencyId` name the nomination it is listed by. */
export type ListedEntity = Named & {
  type: EntityType;
  nominationId?: Id;
  constituencyId?: Id;
  /** How well it matches the voter, from 0 to 100, once there are enough answers. */
  score?: number;
  saved: boolean;
};

/** One filter of the list on the screen: how it is set, and for one with options what they are, `null` being no answer. */
export type DescribedFilter = {
  id: string;
  name: string;
  set: FilterRules;
  options?: Array<{ value: string | null; label: string }>;
};

/** The app as a program reads it: where the voter is, why, what is open and what comes next. */
export type VoterFlowDescription = {
  /** What the address asks for. */
  wanted?: Intent;
  /** The view on the screen; `undefined` while what it needs is being read. */
  shown?: VoterView;
  /** The condition that keeps the wanted view from being shown, and what it asks. */
  unmet?: ConditionId;
  reason?: string;
  steps: Steps;
  suggestions: Array<Suggestion>;
  /** Whether each view can be opened now, and the condition that closes it. */
  views: Array<{ view: AskableView; available: boolean; unmet?: ConditionId }>;
  selection: { elections: Array<Named>; constituencies: Array<Named> };
  /** What a step of the selection, or the questions' introduction, offers while it is shown. */
  choices?: {
    elections?: Array<Named>;
    constituencyGroups?: Array<Named & { constituencies: Array<Named> }>;
    categories?: Array<Named & { chosen: boolean }>;
  };
  /** How many answers the voter has given, how many the results need and how many questions there are. */
  answers: { given: number; needed: number; questions: number };
  /** The question on the screen. */
  question?: {
    id: Id;
    text: string;
    type: string;
    category: string;
    choices?: Array<{ id: Id; label: string }>;
    /** For an answer of several choices: the least and the most it may hold. */
    choose?: { min: number; max: number };
    /** For a number: the range, where the question sets one. */
    range?: { min: number | null; max: number | null };
    answer?: unknown;
    importance?: { weight: number; options: Array<number> };
  };
  /** In the results: the list shown, its top, and the lists and filters there are. */
  results?: ResultsPlace & {
    lists: Array<{ electionId: Id; name: string; tabs: ReadonlyArray<EntityType> }>;
    total: number;
    top: Array<ListedEntity>;
    filters: Array<DescribedFilter>;
  };
  /** The voter's list of candidates and parties. */
  saved: ReadonlyArray<Bookmark>;
};

export type VoterPort = {
  /** The app's views and conditions in words, for a program's instructions. */
  guide: () => string;
  describe: () => VoterFlowDescription;
  /** The Commands as a program's tools: each with what it does, its effect and the JSON Schema of its payload. */
  tools: () => Array<{ name: string; description: string; effect: CommandEffect; payload: unknown }>;
  commands: VoterAppCommands;
};

function named({ id, name }: Named): Named {
  return { id, name };
}

/** Opens the door to the app a voter context is of. */
export function createVoterPort(ctx: VoterContext): VoterPort {
  const { flow } = ctx;

  function listed(item: MaybeWrappedEntityVariant): ListedEntity {
    const { entity, nomination, match } = unwrapEntity(item);
    return {
      ...named(entity),
      type: entity.type,
      ...(nomination && { nominationId: nomination.id, constituencyId: nomination.data.constituencyId }),
      ...(match && { score: match.score }),
      saved: !!nomination && ctx.bookmarks.isBookmarked(nomination)
    };
  }

  function choices(): VoterFlowDescription['choices'] {
    switch (flow.resolution.view) {
      case 'elections':
        return { elections: ctx.dataRoot.elections.map(named) };
      case 'constituencies':
        return {
          constituencyGroups: ctx.dataRoot.constituencyGroups.map((group) => ({
            ...named(group),
            constituencies: group.constituencies.map(named)
          }))
        };
      case 'questionsIntro':
        return {
          categories: ctx.opinionQuestionCategories.map((category) => ({
            ...named(category),
            chosen: ctx.selectedQuestionCategoryIds.includes(category.id)
          }))
        };
      default:
        return undefined;
    }
  }

  function question(): VoterFlowDescription['question'] {
    const { question, answer } = flow.question;
    if (!question) return undefined;
    const { id, text, type, category } = question;
    const { enabled, options, getWeight } = ctx.questionWeights;
    return {
      id,
      text,
      type,
      category: category.name,
      ...(isChoiceQuestion(question) && { choices: question.choices.map(({ id, label }) => ({ id, label })) }),
      ...((isMultipleChoiceCategoricalQuestion(question) || isPreferenceOrderQuestion(question)) && {
        // An answer holds one choice at the least: none at all is no answer.
        choose: { min: Math.max(1, question.effectiveMinSelections), max: question.effectiveMaxSelections }
      }),
      ...(isNumberQuestion(question) && { range: { min: question.min, max: question.max } }),
      answer: answer?.value,
      ...(enabled && { importance: { weight: getWeight(id), options: options.map(({ weight }) => weight) } })
    };
  }

  function filters(items: Array<MaybeWrappedEntityVariant>): Array<DescribedFilter> {
    return (ctx.filterContext.filterGroup?.filters ?? []).map((filter) => ({
      id: filter.id ?? '',
      name: filter.name,
      set: filterRulesOf(filter),
      ...(isEnumeratedFilter<MaybeWrappedEntityVariant, AnyEntityVariant>(filter) && {
        options: filter.parseValues(items).map(({ value, object }) => ({
          value: isMissing(value) ? null : (value as string),
          label: labelOf(object)
        }))
      })
    }));
  }

  function results(): VoterFlowDescription['results'] {
    const { facts, resolution, resultsPlace } = flow;
    if (resolution.view !== 'results' || resolution.pending) return undefined;
    const { electionId, tab } = resultsPlace;
    const items = (electionId && tab && ctx.getMatches(electionId, tab)) || [];
    return {
      ...resultsPlace,
      lists: (facts.results?.elections ?? [])
        .filter((election) => election.listed)
        .map(({ id, tabs }) => ({ electionId: id, name: ctx.dataRoot.getElection(id).name, tabs })),
      total: items.length,
      top: items.slice(0, LISTED).map(listed),
      filters: filters(items)
    };
  }

  function describe(): VoterFlowDescription {
    const { facts, intent, resolution } = flow;
    const { unmet } = resolution;
    const all = facts.questions?.all ?? [];
    // A plain copy: what is read here may be a reactive object of the app's.
    return JSON.parse(
      JSON.stringify({
        wanted: intent,
        shown: resolution.pending ? undefined : resolution.view,
        ...(unmet && { unmet, reason: explain(unmet) }),
        steps: flow.steps,
        suggestions: flow.suggestions,
        views: ASKABLE_VIEWS.map((view) => flow.availabilityOf(view)),
        selection: {
          elections: ctx.selectedElections.map(named),
          constituencies: ctx.selectedConstituencies.map(named)
        },
        choices: choices(),
        answers: {
          given: all.filter((q) => q.answered).length,
          needed: answersNeeded(facts),
          questions: all.length
        },
        question: question(),
        results: results(),
        saved: ctx.bookmarks.items
      } satisfies VoterFlowDescription)
    ) as VoterFlowDescription;
  }

  function tools(): ReturnType<VoterPort['tools']> {
    const all: Record<string, CommandDefinition> = { ...VOTER_APP_COMMANDS, ...APP_COMMANDS };
    return Object.entries(all)
      .filter(([, { programUse }]) => programUse?.tool !== false)
      .map(([name, { description, effect, payload }]) => ({
        name,
        description,
        effect,
        payload: z.toJSONSchema(payload, { io: 'input' })
      }));
  }

  function guide(): string {
    const askable: ReadonlyArray<string> = ASKABLE_VIEWS;
    const notes = Object.entries(VIEW_NOTES).map(([view, note]) => ({ view, line: `- ${view}: ${note}` }));
    return [
      'Views that can be asked for:',
      ...notes.filter(({ view }) => askable.includes(view)).map(({ line }) => line),
      'Views shown only in place of another:',
      ...notes.filter(({ view }) => !askable.includes(view)).map(({ line }) => line),
      'What the views need:',
      ...Object.entries(CONDITION_NOTES).map(([condition, note]) => `- ${condition}: ${note}`),
      'Asking for a view that something is missing for is safe: another view is shown, and the answer names what was missing as `unmet`.'
    ].join('\n');
  }

  return { guide, describe, tools, commands: ctx.commands };
}

function labelOf(object: object | undefined): string {
  if (!object) return '';
  if ('shortName' in object) return String(object.shortName);
  return 'label' in object ? String(object.label) : '';
}
