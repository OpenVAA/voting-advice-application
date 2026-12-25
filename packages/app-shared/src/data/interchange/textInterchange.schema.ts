import * as fields from './core/fields';
import { defineInterchangeCollection, defineInterchangeFormat } from './core/format';

/**
 * The text interchange format, version 1: the applications' texts by key, each in every locale of a project, as a translator reads and returns them. A table has one column per locale.
 *
 * Every top-level construction is marked pure, as in the question format.
 */

/** The texts of a document. A text's external id is its key. */
export const TEXT_COLLECTION = /* @__PURE__ */ (() =>
  defineInterchangeCollection({
    kind: 'text',
    fields: { external_id: fields.externalId(), text: fields.localized() }
  }))();

/** The text interchange format. */
export const TEXT_FORMAT = /* @__PURE__ */ (() =>
  defineInterchangeFormat({ format: 'openvaa-texts', version: 1, collections: { texts: TEXT_COLLECTION } }))();
