/** The stored content of a whole project as an export writes it and an import is planned against it. */

import { ENTITY_FORMAT, PROJECT_FORMAT, STRUCTURE_FORMAT } from '@openvaa/app-shared';
import { readEntities } from './entityReader';
import { readQuestions } from './questionReader';
import { readStoredRows } from './storedRows';
import type { ProjectImportContext } from '#lib/admin/project/projectRules.ts';
import type { EntityReadWriter } from './entityReader';
import type { QuestionReadWriter } from './questionReader';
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
    const structureRead = readStoredRows(STRUCTURE_FORMAT, writer, locales);
    const questionRows = writer.listQuestionInterchangeRows();
    const [structure, questions, entities] = await Promise.all([
      structureRead,
      readQuestions(request, writer, locales, questionRows),
      readEntities(
        'options' in request ? { options: [...request.options, ...Object.keys(ENTITY_FORMAT.collections)] } : request,
        writer,
        locales,
        { structure: structureRead, questionRows }
      )
    ]);
    if (structure.type !== 'success') return structure;
    if (questions.type !== 'success') return questions;
    if (entities.type !== 'success') return entities;

    const parts = [structure, questions, entities];
    return {
      type: 'success',
      document: { ...structure.document, ...questions.document, ...entities.document, ...PROJECT_CONTENT_HEADER },
      stored: {
        items: { ...structure.stored.items, ...questions.stored.items, ...entities.stored.items },
        references: {},
        unservedLocales: [...new Set(parts.flatMap(({ stored }) => stored.unservedLocales ?? []))].sort(),
        ...('patch' in request
          ? {
              context: {
                entities: entities.stored.context,
                questions: questions.stored.context
              } as ProjectImportContext
            }
          : {})
      },
      unservedText: { ...structure.unservedText, ...questions.unservedText, ...entities.unservedText },
      imageCount: parts.reduce((sum, { imageCount }) => sum + imageCount, 0),
      pendingParents: entities.pendingParents,
      answersOmitted: entities.answersOmitted
    };
  };
}

/** The members that name the format of a project's document and its version. */
export const PROJECT_CONTENT_HEADER = { format: PROJECT_FORMAT.format, version: PROJECT_FORMAT.version };
