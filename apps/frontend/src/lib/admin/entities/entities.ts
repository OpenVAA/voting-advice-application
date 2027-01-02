import { ENTITY_FORMAT, interchangeFields } from '@openvaa/app-shared';
import { defineAdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { AdminCollection, AdminCollectionField } from '#lib/admin/collections/collectionDescription.ts';

/**
 * The entities in the Admin App: the organizations, candidates, factions and alliances of a project, each a described collection. The contestant list and page show organizations and candidates with their accounts and nominations; the pages made from these descriptions edit every stored field.
 *
 * The fields of `editor` are the ones the form shows. Nominations, answers and invitations have editors of their own on the pages, and custom data is changed through an import alone. All four are among `fields` because an import and an export name them.
 */

/** The fields that the four collections share. */
const SHARED_FIELDS = {
  short_name: { label: 'common.shortName' },
  info: { label: 'adminApp.structure.fields.info', multiline: true },
  color: { label: 'common.color' },
  confirmed: { label: 'adminApp.entities.fields.confirmed', hint: 'adminApp.entities.fields.confirmedHint' },
  sort_order: { label: 'adminApp.structure.fields.position', hint: 'adminApp.structure.fields.positionHint' },
  subtype: { label: 'adminApp.import.changes.fields.subtype' },
  custom_data: { label: 'adminApp.import.changes.fields.customData' },
  nominations: { label: 'adminApp.entities.transfer.fields.nomination' }
} as const satisfies Record<string, AdminCollectionField>;

/** The fields of the entities that have editors of their own, which an import and an export move. */
const CONTESTANT_FIELDS = {
  ...SHARED_FIELDS,
  answers: { label: 'adminApp.entities.transfer.fields.answers' },
  invitation: { label: 'adminApp.entities.transfer.fields.invitation' }
} as const satisfies Record<string, AdminCollectionField>;

/** What every entity's delete can take with it, or be stopped by. */
const SHARED_DELETION = {
  nominations: 'adminApp.structure.deletion.nominations',
  listed_nominations: 'adminApp.entities.deletion.listed'
} as const;

/** What the delete of an entity that has editors of its own takes with it besides. */
const CONTESTANT_DELETION = {
  ...SHARED_DELETION,
  answers: 'adminApp.entities.deletion.answers',
  accounts: 'adminApp.entities.deletion.accounts',
  invitations: 'adminApp.entities.deletion.invitations'
} as const;

/** The candidates of a project. */
export const CANDIDATES = defineAdminCollection({
  format: ENTITY_FORMAT,
  name: 'candidates',
  testId: 'admin-candidates',
  permission: 'project.edit_entities',
  texts: {
    title: 'adminApp.contestants.lists.candidate.title',
    newTitle: 'adminApp.entities.candidates.newTitle',
    editTitle: 'adminApp.entities.candidates.editTitle',
    created: 'adminApp.entities.candidates.created',
    untitled: 'adminApp.contestants.noName',
    kind: 'adminApp.entities.candidates.kind',
    deleteBody: 'adminApp.entities.candidates.deleteBody',
    deletion: CONTESTANT_DELETION
  },
  fields: { ...CONTESTANT_FIELDS, first_name: { label: 'common.firstName' }, last_name: { label: 'common.lastName' } },
  columns: ['last_name', 'first_name', 'confirmed', 'external_id'],
  nameFields: ['first_name', 'last_name'],
  editor: ['first_name', 'last_name', 'short_name', 'info', 'color', 'subtype', 'sort_order', 'confirmed'],
  entity: {
    type: 'candidate',
    imageLabel: 'common.entityImage.candidate',
    newName: 'adminApp.entities.candidates.newName'
  }
});

/** The organizations of a project. */
export const ORGANIZATIONS = defineAdminCollection({
  format: ENTITY_FORMAT,
  name: 'organizations',
  testId: 'admin-organizations',
  permission: 'project.edit_entities',
  texts: {
    title: 'adminApp.contestants.lists.organization.title',
    newTitle: 'adminApp.entities.organizations.newTitle',
    editTitle: 'adminApp.entities.organizations.editTitle',
    created: 'adminApp.entities.organizations.created',
    untitled: 'adminApp.contestants.noName',
    kind: 'adminApp.entities.organizations.kind',
    deleteBody: 'adminApp.entities.organizations.deleteBody',
    deletion: { ...CONTESTANT_DELETION, factions: 'adminApp.entities.deletion.factions' }
  },
  fields: { ...CONTESTANT_FIELDS, name: { label: 'common.name' } },
  columns: ['name', 'confirmed', 'external_id'],
  editor: ['name', 'short_name', 'info', 'color', 'subtype', 'sort_order', 'confirmed'],
  entity: {
    type: 'organization',
    imageLabel: 'common.entityImage.organization',
    newName: 'adminApp.entities.organizations.newName'
  }
});

/** The factions of a project. */
export const FACTIONS = defineAdminCollection({
  format: ENTITY_FORMAT,
  name: 'factions',
  testId: 'admin-factions',
  permission: 'project.edit_entities',
  texts: {
    title: 'adminApp.entities.factions.title',
    intro: 'adminApp.entities.factions.intro',
    newTitle: 'adminApp.entities.factions.newTitle',
    editTitle: 'adminApp.entities.factions.editTitle',
    created: 'adminApp.entities.factions.created',
    untitled: 'adminApp.contestants.noName',
    kind: 'adminApp.entities.factions.kind',
    deleteBody: 'adminApp.entities.factions.deleteBody',
    deletion: SHARED_DELETION
  },
  fields: {
    ...SHARED_FIELDS,
    confirmed: { label: 'adminApp.entities.fields.confirmed' },
    name: { label: 'common.name' },
    organization: { label: 'adminApp.entities.fields.organization' }
  },
  columns: ['name', 'organization', 'confirmed', 'external_id'],
  editor: ['name', 'organization', 'short_name', 'info', 'color', 'subtype', 'sort_order', 'confirmed'],
  entity: {
    type: 'faction',
    imageLabel: 'common.entityImage.organization',
    newName: 'adminApp.entities.factions.newName'
  }
});

/** The alliances of a project. Their members are the organizations nominated under them. */
export const ALLIANCES = defineAdminCollection({
  format: ENTITY_FORMAT,
  name: 'alliances',
  testId: 'admin-alliances',
  permission: 'project.edit_entities',
  texts: {
    title: 'adminApp.entities.alliances.title',
    intro: 'adminApp.entities.alliances.intro',
    newTitle: 'adminApp.entities.alliances.newTitle',
    editTitle: 'adminApp.entities.alliances.editTitle',
    created: 'adminApp.entities.alliances.created',
    untitled: 'adminApp.contestants.noName',
    kind: 'adminApp.entities.alliances.kind',
    deleteBody: 'adminApp.entities.alliances.deleteBody',
    deletion: SHARED_DELETION
  },
  fields: {
    ...SHARED_FIELDS,
    confirmed: { label: 'adminApp.entities.fields.confirmed' },
    name: { label: 'common.name' }
  },
  derived: {
    members: {
      field: interchangeFields.referenceList('organizations', 'member_ids'),
      label: 'adminApp.contestants.lists.organization.title',
      hint: 'adminApp.entities.fields.membersHint'
    }
  },
  columns: ['name', 'members', 'confirmed', 'external_id'],
  editor: ['name', 'short_name', 'info', 'color', 'subtype', 'sort_order', 'confirmed'],
  entity: {
    type: 'alliance',
    imageLabel: 'common.entityImage.organization',
    newName: 'adminApp.entities.alliances.newName'
  }
});

/** The collection of each type of entity that has editors of its own. */
export const CONTESTANTS: Readonly<Record<ServedEntityType, AdminCollection>> = {
  candidate: CANDIDATES,
  organization: ORGANIZATIONS
};
