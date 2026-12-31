/**
 * The door for a program that reads and drives the Voter App instead of a person: a chat assistant, a test, a guided tour. It offers three things, all in plain data: a guide of the app's views and their conditions, a description of where the voter is now, and the Voter App's Commands.
 *
 * A Command goes the way a press of a button does, through the view controller, so a program can reach nothing a voter cannot.
 */

import { isChoiceQuestion } from '@openvaa/data';
import { z } from 'zod';
import { VOTER_APP_COMMANDS } from '#lib/commands/voter/index.ts';
import { explain } from './controller';
import { answeredCount, answersNeeded } from './facts';
import { GATE_NOTES, VIEW_NOTES } from './views';
import type { Id } from '@openvaa/core';
import type { CommandEffect } from '#lib/commands/index.ts';
import type { VoterAppCommands } from '#lib/commands/voter/index.ts';
import type { VoterContext } from '../contexts/voter';
import type { Condition, ResultsPlace, Steps, Suggestion } from './controller';
import type { GateId, Intent, OpenViewId, ViewId } from './views';
import type { VoterFlow } from './voterFlow.svelte';

export type FlowDescription = {
  /** What the address asks for. */
  wanted?: Intent;
  /** The view on the screen. It differs from the wanted one while a condition is unmet. */
  shown?: ViewId;
  /** The unmet condition the shown view resolves. */
  blockedBy?: GateId;
  steps: Steps;
  suggestions: Array<Suggestion>;
  /** Every view with its conditions in the order they are checked. */
  views: Record<OpenViewId, Array<Condition>>;
  answers: { given: number; needed: number; questions: number };
  /** What a picker offers, while one is shown. */
  choices?: {
    elections?: Array<{ id: Id; name: string }>;
    constituencyGroups?: Array<{ name: string; constituencies: Array<{ id: Id; name: string }> }>;
  };
  /** In the results: the shown list, the open details, and the lists that can be asked for. */
  results?: ResultsPlace & { lists: Array<{ electionId: Id; name: string; tabs: Array<string> }> };
  /** The shown question. */
  question?: {
    id: Id;
    text: string;
    type: string;
    category: string;
    choices?: Array<{ id: Id; label: string }>;
    answer?: unknown;
  };
};

export type FlowPort = {
  /** The app's views and conditions in words, for a program's instructions. */
  guide: () => string;
  describe: () => FlowDescription;
  /** The Voter App's Commands as a program's tools: each with its name, what it does, its effect and the form of its input. */
  tools: () => Array<{ name: string; description: string; effect: CommandEffect; input: unknown }>;
  /** The Commands themselves. A move answers which view it leads to, before the page has changed. */
  commands: VoterAppCommands;
};

export function createFlowPort(flow: VoterFlow, ctx: VoterContext): FlowPort {
  function describe(): FlowDescription {
    const { facts, resolution } = flow;
    const question = flow.question.question;
    return {
      wanted: resolution?.intent,
      shown: resolution?.view,
      blockedBy: resolution?.gate,
      steps: flow.steps,
      suggestions: flow.suggestions,
      views: explain(facts),
      answers: {
        given: answeredCount(facts),
        needed: answersNeeded(facts),
        questions: facts.questions.selected.length
      },
      choices:
        resolution?.view === 'elections'
          ? { elections: ctx.dataRoot.elections.map(({ id, name }) => ({ id, name })) }
          : resolution?.view === 'constituencies'
            ? {
                constituencyGroups: ctx.dataRoot.constituencyGroups.map((group) => ({
                  name: group.name,
                  constituencies: group.constituencies.map(({ id, name }) => ({ id, name }))
                }))
              }
            : undefined,
      results:
        resolution?.view === 'results'
          ? {
              ...flow.resultsPlace,
              lists: facts.results.map((list) => ({ ...list, name: ctx.dataRoot.getElection(list.electionId).name }))
            }
          : undefined,
      question: question && {
        id: question.id,
        text: question.text,
        type: question.type,
        category: question.category.name,
        choices: isChoiceQuestion(question) ? question.choices.map(({ id, label }) => ({ id, label })) : undefined,
        answer: flow.question.answer?.value
      }
    };
  }

  function tools(): ReturnType<FlowPort['tools']> {
    return Object.entries(VOTER_APP_COMMANDS).map(([name, { description, effect, payload }]) => ({
      name,
      description,
      effect,
      input: z.toJSONSchema(payload)
    }));
  }

  function guide(): string {
    const lines = ['Views, each with the conditions it needs in the order they are checked:'];
    for (const [view, conditions] of Object.entries(explain(flow.facts)) as Array<[OpenViewId, Array<Condition>]>) {
      lines.push(`- ${view}: ${VIEW_NOTES[view]}`);
      for (const { gate, resolvedBy, leadsTo } of conditions)
        lines.push(
          `  - needs that ${GATE_NOTES[gate]}; otherwise ${
            resolvedBy ? `"${resolvedBy}" is shown in its place` : `it leads to "${leadsTo?.view}"`
          }`
        );
    }
    lines.push(
      'Views shown only in place of another:',
      ...(['maintenance', 'full', 'loading', 'loadError', 'answerSaving', 'noQuestions', 'notFound'] as const).map(
        (view) => `- ${view}: ${VIEW_NOTES[view]}`
      ),
      'Asking for a view whose condition is unmet is safe: the resolving view is shown, and the wanted view follows by itself once the condition is met.'
    );
    return lines.join('\n');
  }

  return { guide, describe, tools, commands: flow.commands };
}
