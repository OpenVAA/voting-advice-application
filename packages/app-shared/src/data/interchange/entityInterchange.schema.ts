import * as fields from './core/fields';
import { defineInterchangeCollection, defineInterchangeFormat } from './core/format';
import type { InterchangeDocument } from './core/format';

/**
 * The entity interchange format, version 1: one document of a project's organizations, candidates, factions and alliances. A faction names its organization by external id.
 *
 * An entity's nominations name their election, constituency and parent by external id: a candidate stands under a party or a faction, a party under an alliance, and a faction always under its own party. Who is in an alliance is told by the nominations of its parties. A candidate's or a party's answers are keyed by the questions' external ids. Its `invitation` is an address to invite or the word {@link CODE_INVITATION} for a registration code; an export holds addresses alone, and only when they are asked for.
 *
 * Images are left out, as in the other formats.
 *
 * Every top-level construction is marked pure, as in the question format.
 */

/** The value of an `invitation` that asks for a registration code. */
export const CODE_INVITATION = 'code';

/** The organizations of a document. */
export const ORGANIZATION_COLLECTION = /* @__PURE__ */ organizationCollection();

/** Build {@link ORGANIZATION_COLLECTION}. */
function organizationCollection() {
  return defineInterchangeCollection({
    kind: 'organization',
    key: 'organizations',
    fields: {
      external_id: fields.externalId(),
      name: fields.kept(fields.localized()),
      ...sharedFields(),
      nominations: nominations({ alliance: fields.reference('alliances', 'alliance_id') }),
      ...contestantFields()
    }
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
      ...sharedFields(),
      nominations: nominations({
        organization: fields.reference('organizations', 'organization_id'),
        faction: fields.reference('factions', 'faction_id')
      }),
      ...contestantFields()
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
      ...sharedFields(),
      nominations: nominations({})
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
    fields: {
      external_id: fields.externalId(),
      name: fields.kept(fields.localized()),
      ...sharedFields(),
      nominations: nominations({})
    }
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

/** The fields of the entities that have editors and answers of their own. */
function contestantFields() {
  return { answers: fields.answers(), invitation: fields.kept(fields.text()) };
}

/** The nominations of an entity, whose parent is one of `parents`. */
function nominations<const TParents extends Readonly<Record<string, ReturnType<typeof fields.reference>>>>(
  parents: TParents
) {
  return fields.records({
    election: fields.required(fields.reference('elections', 'election_id')),
    constituency: fields.required(fields.reference('constituencies', 'constituency_id')),
    ...parents,
    election_round: fields.integer({ min: 1 }),
    election_symbol: fields.text(),
    confirmed: fields.boolean()
  });
}
