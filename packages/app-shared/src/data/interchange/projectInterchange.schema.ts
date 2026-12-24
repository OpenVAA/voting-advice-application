import { defineInterchangeFormat } from './core/format';
import { ENTITY_FORMAT } from './entityInterchange.schema';
import { QUESTION_FORMAT } from './questionInterchange.schema';
import { STRUCTURE_FORMAT } from './structureInterchange.schema';
import type { InterchangeDocument } from './core/format';

/**
 * The project interchange format, version 1: one JSON document of a project's electoral structure, questions and entities, each collection exactly as its own format holds it. Images are left out, as there.
 */

/** The project interchange format. */
export const PROJECT_FORMAT = /* @__PURE__ */ projectFormat();

/** Build {@link PROJECT_FORMAT}. */
function projectFormat() {
  return defineInterchangeFormat({
    format: 'openvaa-project',
    version: 1,
    collections: { ...STRUCTURE_FORMAT.collections, ...QUESTION_FORMAT.collections, ...ENTITY_FORMAT.collections }
  });
}

/** A project interchange document. */
export type ProjectInterchange = InterchangeDocument<typeof PROJECT_FORMAT>;
