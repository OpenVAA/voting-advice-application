import { fail } from '@sveltejs/kit';
import { changedCategoryFields, checkCategory, newCategoryFields } from '#lib/admin/questions/categoryForm.ts';
import { duplicatedQuestionFields, hasOwnMedia } from '#lib/admin/questions/duplicateQuestion.ts';
import { adminRpcFailure, badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { answerTotalOf } from '#lib/server/admin/answerTotal.ts';
import { createQuestion, saveQuestionEdit } from '#lib/server/admin/questionEditor.ts';
import type { AdminQuestionRow, LocalizedString } from '@openvaa/app-shared';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { EditorScope } from '#lib/admin/questions/scopeFields.ts';
import type {
  AdminRefusal,
  AdminWriter,
  ContentWriteOutcome,
  DeleteCategoryOutcome,
  DeleteOutcome,
  VersionedWriteOutcome
} from '#lib/api/adminWriter.ts';
import type { QUESTION_COMMANDS } from '#lib/commands/admin/questions.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/** The prefix of every record these Commands log. */
const LOG_PREFIX = '[Admin App questions]';

/** How many times a publish refused as `changed` is made in all, each after a fresh read. */
const WRITE_ATTEMPTS = 2;

/**
 * The Commands on questions and their categories.
 *
 * The database decides each write: a stale version is answered `changed`, a change of what stored answers mean, or of the wording they were given to, `confirm` until it is confirmed, and a publish of something that lacks what voters need `notReady` with the reasons. No reply carries a database message.
 */
export const questionCommands = {
  createQuestion: async ({ writer, locales }, { question }) => {
    const scope = await scopeOf(writer);
    return createQuestion({ writer, question, locales, scope });
  },

  saveQuestion: async ({ writer, locales }, payload) => {
    const scope = await scopeOf(writer);
    return saveQuestionEdit({ ...payload, writer, locales, scope });
  },

  /** Publish or unpublish a question over the version read just before, never one the caller gave. */
  setQuestionDraft: async ({ writer }, { id, draft }) => {
    for (let attempt = 1; ; attempt++) {
      const stored = await writer.getQuestion(id);
      if (stored.type === 'not-found') return notFound();
      if (stored.type !== 'success') return internalError(LOG_PREFIX, 'setQuestionDraft.read');
      const outcome = await writer.setQuestionDraft(id, draft, stored.question.updated_at);
      if (outcome.type === 'saved') {
        const notice = draft ? 'unpublished' : stored.category.draft ? 'publishedHidden' : 'published';
        return { type: 'done', notice, id } as const;
      }
      if (outcome.type === 'notReady') return notReady(outcome.reasons);
      if (outcome.type !== 'changed' || attempt >= WRITE_ATTEMPTS) return writeRefusal(outcome, 'setQuestionDraft');
    }
  },

  /** The question's answers go with it: the `cascade_question_delete_to_answers` trigger removes them from every candidate and party in the same statement. */
  deleteQuestion: async ({ writer }, { id }) => {
    const outcome = await writer.deleteQuestion(id);
    if (outcome.type === 'deleted') return { type: 'done', notice: 'questionDeleted', id } as const;
    return deleteRefusal(outcome, 'deleteQuestion');
  },

  /** The answers go with the questions, as with {@link questionCommands.deleteQuestion}. */
  deleteQuestions: async ({ writer }, { ids }) => {
    const outcome = await writer.deleteQuestions(ids);
    if (outcome.type === 'deleted') return { type: 'done', notice: 'questionsDeleted' } as const;
    return deleteRefusal(outcome, 'deleteQuestions');
  },

  createQuestionCategory: async ({ writer, locales }, { category }) => {
    const scope = await scopeOf(writer);
    if (!scope) return internalError(LOG_PREFIX, 'createQuestionCategory.scopeChoices');
    const checked = checkCategory(category, { locales, scope });
    if (checked.type === 'invalid') return fail(422, checked);
    const outcome = await writer.createQuestionCategory(newCategoryFields(checked.fields, locales));
    if (outcome.type === 'created') return { type: 'created', id: outcome.id } as const;
    return adminRpcFailure(outcome, LOG_PREFIX, 'createQuestionCategory.write');
  },

  saveQuestionCategory: async ({ writer, locales }, { id, expectedVersion, confirmed, category }) => {
    const [stored, counts, scope] = await Promise.all([
      writer.getQuestionCategory(id),
      writer.getQuestionAnswerCounts(),
      scopeOf(writer)
    ]);
    if (stored.type === 'not-found') return notFound();
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'saveQuestionCategory.read');
    if (!scope) return internalError(LOG_PREFIX, 'saveQuestionCategory.scopeChoices');

    const checked = checkCategory(category, { locales, scope });
    if (checked.type === 'invalid') return fail(422, checked);
    if (stored.category.updated_at !== expectedVersion)
      return fail(409, { type: 'changed' as const, current: stored.category });

    const changes = changedCategoryFields(stored.category, checked.fields, locales);
    if (Object.keys(changes).length === 0) return { type: 'saved', version: stored.category.updated_at } as const;
    const outcome = await writer.saveQuestionCategory(id, changes, expectedVersion, { confirmed });
    if (outcome.type === 'unconfirmed')
      return fail(409, { type: 'confirm' as const, total: answerTotalOf(stored.questions, counts) });
    if (outcome.type === 'notReady') return categoryNotReady(outcome.reasons, stored.questions);
    return categoryAnswer(outcome, writer, id);
  },

  /** Publish or unpublish a category. Its questions keep their own draft flags, and the database refuses the publish while one that is not a draft lacks something. */
  setQuestionCategoryDraft: async ({ writer }, { id, draft }) => {
    for (let attempt = 1; ; attempt++) {
      const stored = await writer.getQuestionCategory(id);
      if (stored.type === 'not-found') return notFound();
      if (stored.type !== 'success') return internalError(LOG_PREFIX, 'setQuestionCategoryDraft.read');
      const outcome = await writer.setQuestionCategoryDraft(id, draft, stored.category.updated_at);
      if (outcome.type === 'saved') {
        const notice = draft ? 'categoryUnpublished' : 'categoryPublished';
        const count = stored.questions.filter((question) => !question.draft).length;
        return { type: 'done', notice, id, count } as const;
      }
      if (outcome.type === 'notReady') return notReady(outcome.reasons);
      if (outcome.type !== 'changed' || attempt >= WRITE_ATTEMPTS)
        return writeRefusal(outcome, 'setQuestionCategoryDraft');
    }
  },

  /** The foreign key from its questions decides whether the category is empty: a delete while questions belong to it is refused with `inUse`, never checked by a count first. */
  deleteQuestionCategory: async ({ writer }, { id }) => {
    const outcome = await writer.deleteQuestionCategory(id);
    if (outcome.type === 'deleted') return { type: 'done', notice: 'categoryDeleted', id } as const;
    if (outcome.type === 'inUse') return fail(422, { type: 'refused' as const, reason: 'inUse' as const });
    return deleteRefusal(outcome, 'deleteQuestionCategory');
  },

  reorderQuestions: async ({ writer }, { order, moved, confirmed }) => {
    const outcome = await writer.reorderQuestions(order, { moved, confirmed });
    if (outcome.type === 'saved') return { type: 'reordered' } as const;
    if (outcome.type === 'stale') return fail(409, { type: 'stale' as const });
    if (outcome.type === 'unconfirmed') {
      const counts = await writer.getQuestionAnswerCounts();
      return fail(409, { type: 'confirm' as const, total: answerTotalOf(moved, counts) });
    }
    return adminRpcFailure(outcome, LOG_PREFIX, 'reorderQuestions');
  },

  duplicateQuestion: async ({ writer }, { id }) => {
    const stored = await writer.getQuestion(id);
    if (stored.type === 'not-found') return notFound();
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'duplicateQuestion.read');
    const outcome = await writer.createQuestion(duplicatedQuestionFields(stored.question), { after: id });
    if (outcome.type === 'created')
      return { type: 'created', id: outcome.id, isMediaLeftOut: hasOwnMedia(stored.question) } as const;
    return adminRpcFailure(outcome, LOG_PREFIX, 'duplicateQuestion.write');
  }
} satisfies CommandHandlers<typeof QUESTION_COMMANDS, AdminCommandContext>;

/** The ids a question or a category can be scoped to, or `null` when they cannot be read. */
async function scopeOf(writer: AdminWriter): Promise<EditorScope | null> {
  const outcome = await writer.listScopeExternalIds();
  return outcome.type === 'success' ? outcome : null;
}

/** The answer to a category write. `changed` carries the category as it now is, read afresh. */
async function categoryAnswer(outcome: VersionedWriteOutcome | AdminRefusal, writer: AdminWriter, id: string) {
  switch (outcome.type) {
    case 'saved':
      return { type: 'saved' as const, version: outcome.version };
    case 'changed': {
      const current = await writer.getQuestionCategory(id);
      if (current.type !== 'success') return internalError(LOG_PREFIX, 'saveQuestionCategory.reread');
      return fail(409, { type: 'changed' as const, current: current.category });
    }
    default:
      return adminRpcFailure(outcome, LOG_PREFIX, 'saveQuestionCategory.write');
  }
}

/** A 422 for a published category the save would leave not ready, with the reasons as codes and the names of the questions they name. */
function categoryNotReady(reasons: Array<ReadinessReason>, questions: ReadonlyArray<AdminQuestionRow>) {
  const named = new Set(reasons.flatMap((reason) => (reason.code === 'questionsNotReady' ? reason.questionIds : [])));
  const questionNames: Record<string, LocalizedString | null> = Object.fromEntries(
    questions.filter(({ id }) => named.has(id)).map(({ id, name }) => [id, name])
  );
  return fail(422, { type: 'notReady' as const, reasons, questionNames });
}

/** A 404 for a row the admin cannot see in the project. */
function notFound() {
  return fail(404, { type: 'refused' as const, reason: 'not-found' as const });
}

/** A 422 for an item that may not be published yet, with the reasons as codes. */
function notReady(reasons: Array<ReadinessReason>) {
  return fail(422, { type: 'notReady' as const, reasons });
}

/** The answer to a write that did not save. */
function writeRefusal(outcome: Exclude<ContentWriteOutcome, { type: 'saved' }>, call: string) {
  if (outcome.type === 'changed') return fail(409, { type: 'changed' as const });
  if (outcome.type === 'forbidden') return forbidden();
  if (outcome.type === 'invalid') return badInput();
  return internalError(LOG_PREFIX, call);
}

/** The answer to a delete that did not delete. */
function deleteRefusal(
  outcome: Exclude<DeleteOutcome | DeleteCategoryOutcome, { type: 'deleted' | 'inUse' }>,
  call: string
) {
  if (outcome.type === 'not-found') return notFound();
  return adminRpcFailure(outcome, LOG_PREFIX, call);
}
