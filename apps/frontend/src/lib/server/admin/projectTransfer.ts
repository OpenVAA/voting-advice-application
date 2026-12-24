/** The stored content of a whole project as an export writes it and an import is planned against it. */

import { ENTITY_FORMAT, PROJECT_FORMAT, STRUCTURE_FORMAT } from '@openvaa/app-shared';
import { questionSnapshot } from '#lib/admin/project/projectRules.ts';
import { entityReader } from './entityTransfer';
import { answersFitOf, readQuestionSnapshot } from './questionTransfer';
import { readStoredRows } from './storedRows';
import type { AnyImportPatch, QuestionImportPatch } from '@openvaa/app-shared';
import type { EntityImportContext } from '#lib/admin/entities/import/entityImportContext.ts';
import type { ProjectImportContext } from '#lib/admin/project/projectRules.ts';
import type { EntityReadWriter } from './entityTransfer';
import type { QuestionReadWriter } from './questionTransfer';
import type { StoredReader } from './storedRows';

/** The writer's methods that a read of a project uses. */
export type ProjectReadWriter = EntityReadWriter & QuestionReadWriter;

/**
 * What reads a project's electoral structure, questions and entities, each as its own transfer does. An export always holds all of them, and the answers and addresses only when asked for.
 * @param writer - The admin's writer.
 * @param locales - The project's locales.
 */
export function projectReader(writer: ProjectReadWriter, locales: ReadonlyArray<string>): StoredReader {
  return async (request) => {
    const [structure, questions, entities] = await Promise.all([
      readStoredRows(STRUCTURE_FORMAT, writer, locales),
      readQuestionSnapshot(writer, locales),
      entityReader(
        writer,
        locales
      )('options' in request ? { options: [...request.options, ...Object.keys(ENTITY_FORMAT.collections)] } : request)
    ]);
    if (structure.type !== 'success') return structure;
    if (questions.type !== 'success') return questions;
    if (entities.type !== 'success') return entities;

    const { stored: snapshot, counts } = questions;
    const items = {
      ...structure.stored.items,
      question_categories: snapshot.categories.map(({ item, updated_at }) => ({ item, updated_at })),
      questions: snapshot.questions.map(({ item, editorRow }) => ({ item, updated_at: editorRow.updated_at })),
      ...entities.stored.items
    };
    const context: ProjectImportContext = {
      entities: entities.stored.context as EntityImportContext,
      questions: {
        scope: snapshot.scope,
        counts,
        categories: snapshot.categories.map(({ id, draft }) => ({ id, draft })),
        editorRows: snapshot.questions.map(({ editorRow }) => editorRow)
      }
    };
    if ('patch' in request) {
      const { patch } = request as { patch: AnyImportPatch };
      const answersFit = await answersFitOf(
        writer,
        patch as unknown as QuestionImportPatch,
        questionSnapshot(items, context.questions, patch),
        counts,
        locales
      );
      if (!answersFit) return { type: 'failure' };
      context.questions.answersFit = answersFit;
    }
    return {
      type: 'success',
      document: { ...structure.document, ...questions.document, ...entities.document, ...HEADER },
      stored: {
        items,
        references: {},
        unservedLocales: [
          ...new Set(
            [structure.stored, snapshot, entities.stored].flatMap(({ unservedLocales }) => unservedLocales ?? [])
          )
        ].sort(),
        context
      },
      unservedText: { ...structure.unservedText, ...questions.unservedText, ...entities.unservedText },
      imageCount: structure.imageCount + questions.imageCount + entities.imageCount,
      pendingParents: entities.pendingParents
    };
  };
}

/** What names the document's own format, over the parts' names of theirs. */
const HEADER = { format: PROJECT_FORMAT.format, version: PROJECT_FORMAT.version };
