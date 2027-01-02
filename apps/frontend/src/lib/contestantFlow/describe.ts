/**
 * The Contestant App as a program reads it: where the user is, why, what is open, what comes next, and the candidate or party on the screen with its nominations and questions. It is plain data, and holds nothing the signed-in user cannot see.
 */

import { allowedParentTypes } from '@openvaa/data';
import { admissibleElectionsOf } from '#lib/contestant/nominations/index.ts';
import { unansweredQuestionsOf } from '#lib/contestant/tasks/index.ts';
import { describeQuestion } from '#lib/flow/index.ts';
import { explain } from './controller';
import type { Id } from '@openvaa/core';
import type { AllowedParentTypes, AnyQuestionVariant, EntityType } from '@openvaa/data';
import type { EntityNomination } from '#lib/api/base/dataWriter.type.ts';
import type { TaskId, TaskStatus } from '#lib/contestant/tasks/index.ts';
import type { ContestantContext } from '#lib/contexts/contestant/index.ts';
import type { DescribedQuestion } from '#lib/flow/index.ts';
import type { ContestantFlow } from './contestantFlow.svelte';
import type { ConditionId, ContestantView, EntityRef, EntityView, Intent } from './views';

type Named = { id: Id; name: string };

/** One question the entity is asked, with its saved answer in the form `updateAnswers` takes. */
export type DescribedEntityQuestion = DescribedQuestion & {
  kind: 'info' | 'opinion';
  required: boolean;
  /** Whether the saved answer answers the question. */
  answered: boolean;
  answer?: unknown;
  /** Whether a form on the screen holds an answer that is not saved. */
  unsaved: boolean;
};

/** The candidate or party on the screen. */
export type DescribedEntity = EntityRef & {
  name: string;
  /** Whether an administrator has confirmed it: the names of a confirmed one are changed by request. */
  confirmed: boolean;
  /** What the next write of its answers or properties gives as `expectedVersion`. */
  version: string;
  tasks: Array<{ id: TaskId; status?: TaskStatus }>;
  nominations: ReadonlyArray<EntityNomination>;
  /** The elections it can be nominated in, with what a nomination there stands under. Empty while its nominations cannot be edited. */
  elections: Array<Named & { constituencies: Array<Named>; parent: AllowedParentTypes }>;
  /** Empty while it has no nomination, which decides what it is asked. */
  questions: Array<DescribedEntityQuestion>;
};

/** The app as a program reads it: where it is, why, what is open and what comes next. */
export type ContestantFlowDescription = {
  wanted?: Intent;
  shown?: ContestantView;
  gate?: string;
  blockedBy?: ConditionId;
  reason?: string;
  /** The candidates and parties the signed-in user edits. */
  entities: Array<EntityRef & { name: string }>;
  /** The one on the screen, once it is read. */
  entity?: DescribedEntity;
  /** The entity's views, with the condition that closes each closed one. */
  views: Array<{ view: EntityView; available: boolean; unmet?: ConditionId }>;
  /** The next logical step of the entity. */
  next?: Intent;
};

/** What the description reads of the contestant context. */
export type DescribedContext = Pick<
  ContestantContext,
  | 'dataRoot'
  | 'entities'
  | 'infoQuestions'
  | 'locale'
  | 'nominationEntryOffered'
  | 'nominations'
  | 'opinionQuestions'
  | 'selectedEntity'
  | 'taskState'
  | 'userData'
>;

type ListedEntity = ContestantContext['entities'][number];

function nameOf(entity: ListedEntity): string {
  return entity.type === 'candidate' ? `${entity.firstName} ${entity.lastName}`.trim() : entity.name;
}

function describeEntity(ctx: DescribedContext): DescribedEntity | undefined {
  const { selectedEntity, userData, taskState } = ctx;
  const saved = userData.savedEntityData;
  const version = userData.current?.version;
  if (!selectedEntity || !version || saved?.id !== selectedEntity.id) return undefined;
  const { type, id, confirmed } = selectedEntity;
  return {
    type,
    id,
    name: nameOf(selectedEntity),
    confirmed,
    version,
    tasks: taskState.tasks.map(({ id, status }) => ({ id, status })),
    nominations: ctx.nominations ?? [],
    elections: ctx.nominationEntryOffered ? electionsFor(ctx, type) : [],
    questions: [
      ...describeQuestions(ctx, ctx.infoQuestions, 'info'),
      ...describeQuestions(ctx, ctx.opinionQuestions, 'opinion')
    ]
  };
}

function electionsFor({ dataRoot }: DescribedContext, type: EntityType): DescribedEntity['elections'] {
  return admissibleElectionsOf(dataRoot.elections, type).map(({ id, name, nominationShape, constituencyGroups }) => ({
    id,
    name,
    constituencies: constituencyGroups.flatMap(({ constituencies }) =>
      constituencies.map(({ id, name }) => ({ id, name }))
    ),
    parent: allowedParentTypes(nominationShape, type)
  }));
}

function describeQuestions(
  { locale, userData }: DescribedContext,
  questions: ReadonlyArray<AnyQuestionVariant>,
  kind: DescribedEntityQuestion['kind']
): Array<DescribedEntityQuestion> {
  const answers = userData.savedEntityData?.answers;
  const unanswered = unansweredQuestionsOf(questions, answers, locale);
  return questions.map((question) => ({
    ...describeQuestion(question),
    kind,
    required: question.required,
    answered: !unanswered.includes(question),
    answer: answers?.[question.id],
    unsaved: userData.unsavedQuestionIds.includes(question.id)
  }));
}

export function describeContestantApp(ctx: DescribedContext, flow: ContestantFlow): ContestantFlowDescription {
  const { intent, resolution } = flow;
  // A plain copy: what is read here may be a reactive object of the app's.
  return JSON.parse(
    JSON.stringify({
      wanted: intent,
      shown: resolution?.view,
      gate: resolution?.gate,
      blockedBy: resolution?.unmet,
      reason: resolution && explain(resolution),
      entities: ctx.entities.map((entity) => ({ type: entity.type, id: entity.id, name: nameOf(entity) })),
      entity: describeEntity(ctx),
      views: intent?.entity ? flow.open(intent.entity) : [],
      next: flow.next
    } satisfies ContestantFlowDescription)
  ) as ContestantFlowDescription;
}
