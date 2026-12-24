import * as fields from './core/fields';
import { defineInterchangeCollection, defineInterchangeFormat } from './core/format';
import type { InterchangeDocument } from './core/format';

/**
 * The entity interchange format, version 1: one document of a project's organizations, candidates, factions and alliances. A faction names its organization by external id.
 *
 * Images are left out, as in the other formats. Who is in an alliance is told by nominations, which this format does not hold.
 *
 * Every top-level construction is marked pure, as in the question format.
 */

/** The organizations of a document. */
export const ORGANIZATION_COLLECTION = /* @__PURE__ */ organizationCollection();

/** Build {@link ORGANIZATION_COLLECTION}. */
function organizationCollection() {
  return defineInterchangeCollection({
    kind: 'organization',
    key: 'organizations',
    fields: { external_id: fields.externalId(), name: fields.kept(fields.localized()), ...sharedFields() }
  });
}

/** The candidates of a document. */
export const CANDIDATE_COLLECTION = /* @__PURE__ */ candidateCollection();

/** Build {@link CANDIDATE_COLLECTION}. */
function candidateCollection() {
  return defineInterchangeCollection({
    kind: 'candidate',
    key: 'candidates',
    fields: {
      external_id: fields.externalId(),
      first_name: fields.kept(fields.text()),
      last_name: fields.kept(fields.text()),
      ...sharedFields()
    }
  });
}

/** The factions of a document. */
export const FACTION_COLLECTION = /* @__PURE__ */ factionCollection();

/** Build {@link FACTION_COLLECTION}. */
function factionCollection() {
  return defineInterchangeCollection({
    kind: 'faction',
    key: 'factions',
    fields: {
      external_id: fields.externalId(),
      name: fields.kept(fields.localized()),
      organization: fields.kept(fields.reference('organizations', 'organization_id')),
      ...sharedFields()
    }
  });
}

/** The alliances of a document. */
export const ALLIANCE_COLLECTION = /* @__PURE__ */ allianceCollection();

/** Build {@link ALLIANCE_COLLECTION}. */
function allianceCollection() {
  return defineInterchangeCollection({
    kind: 'alliance',
    key: 'alliances',
    fields: { external_id: fields.externalId(), name: fields.kept(fields.localized()), ...sharedFields() }
  });
}

/** The entity interchange format. */
export const ENTITY_FORMAT = /* @__PURE__ */ entityFormat();

/** Build {@link ENTITY_FORMAT}. */
function entityFormat() {
  return defineInterchangeFormat({
    format: 'openvaa-entities',
    version: 1,
    collections: {
      organizations: ORGANIZATION_COLLECTION,
      candidates: CANDIDATE_COLLECTION,
      factions: FACTION_COLLECTION,
      alliances: ALLIANCE_COLLECTION
    }
  });
}

/** An entity interchange document. */
export type EntityInterchange = InterchangeDocument<typeof ENTITY_FORMAT>;

/** The fields every entity type has. */
function sharedFields() {
  return {
    short_name: fields.localized(),
    info: fields.localized(),
    color: fields.color(),
    confirmed: fields.boolean(),
    sort_order: fields.integer(),
    subtype: fields.text(),
    custom_data: fields.object()
  };
}
