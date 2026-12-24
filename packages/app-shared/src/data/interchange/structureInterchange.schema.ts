import { NOMINATION_SHAPE } from '@openvaa/data';
import * as fields from './core/fields';
import { defineInterchangeCollection, defineInterchangeFormat } from './core/format';
import type { InterchangeDocument, InterchangeItemIssue } from './core/format';

/**
 * The structure interchange format, version 1: one document of a project's elections, constituency groups and constituencies, which refer to each other by external id.
 *
 * An election's `constituency_groups` and a group's `constituencies` are the whole set of its links, which the database keeps in join tables. The columns their references name, `constituency_group_ids` and `constituency_ids`, are therefore the admin writer's, not the tables'.
 *
 * Every top-level construction is marked pure, as in the question format.
 */

/** The elections of a document. */
export const ELECTION_COLLECTION = /* @__PURE__ */ electionCollection();

/** Build {@link ELECTION_COLLECTION}. */
function electionCollection() {
  return defineInterchangeCollection({
    kind: 'election',
    key: 'elections',
    fields: {
      external_id: fields.externalId(),
      name: fields.kept(fields.localized()),
      short_name: fields.localized(),
      info: fields.localized(),
      election_start_date: fields.date(),
      election_date: fields.date(),
      nomination_shape: fields.kept(fields.choice(NOMINATION_SHAPE)),
      multiple_rounds: fields.boolean(),
      current_round: fields.integer({ min: 1 }),
      constituency_groups: fields.referenceList('constituency_groups', 'constituency_group_ids'),
      sort_order: fields.integer(),
      color: fields.color(),
      subtype: fields.text(),
      custom_data: fields.object()
    },
    issues: dateIssues
  });
}

/** The constituency groups of a document. */
export const CONSTITUENCY_GROUP_COLLECTION = /* @__PURE__ */ constituencyGroupCollection();

/** Build {@link CONSTITUENCY_GROUP_COLLECTION}. */
function constituencyGroupCollection() {
  return defineInterchangeCollection({
    kind: 'constituencyGroup',
    key: 'constituency_groups',
    fields: {
      external_id: fields.externalId(),
      name: fields.kept(fields.localized()),
      short_name: fields.localized(),
      info: fields.localized(),
      constituencies: fields.referenceList('constituencies', 'constituency_ids'),
      sort_order: fields.integer(),
      color: fields.color(),
      subtype: fields.text(),
      custom_data: fields.object()
    }
  });
}

/** The constituencies of a document. */
export const CONSTITUENCY_COLLECTION = /* @__PURE__ */ constituencyCollection();

/** Build {@link CONSTITUENCY_COLLECTION}. */
function constituencyCollection() {
  return defineInterchangeCollection({
    kind: 'constituency',
    key: 'constituencies',
    fields: {
      external_id: fields.externalId(),
      name: fields.kept(fields.localized()),
      short_name: fields.localized(),
      info: fields.localized(),
      keywords: fields.localized(),
      parent: fields.reference('constituencies', 'parent_id'),
      sort_order: fields.integer(),
      color: fields.color(),
      subtype: fields.text(),
      custom_data: fields.object()
    }
  });
}

/** The structure interchange format. */
export const STRUCTURE_FORMAT = /* @__PURE__ */ structureFormat();

/** Build {@link STRUCTURE_FORMAT}. */
function structureFormat() {
  return defineInterchangeFormat({
    format: 'openvaa-structure',
    version: 1,
    collections: {
      elections: ELECTION_COLLECTION,
      constituency_groups: CONSTITUENCY_GROUP_COLLECTION,
      constituencies: CONSTITUENCY_COLLECTION
    }
  });
}

/** A structure interchange document. */
export type StructureInterchange = InterchangeDocument<typeof STRUCTURE_FORMAT>;

/** An election's first day may not be after its election day. ISO dates compare as text. */
function dateIssues({
  election_start_date: start,
  election_date: end
}: {
  election_start_date?: string;
  election_date?: string;
}): Array<InterchangeItemIssue> {
  return start && end && start > end
    ? [{ code: 'out_of_range', path: ['election_start_date'], params: { maximum: end } }]
    : [];
}
