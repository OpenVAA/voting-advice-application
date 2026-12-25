import { STRUCTURE_FORMAT } from '@openvaa/app-shared';
import { DEFAULT_NOMINATION_SHAPE } from '@openvaa/data';
import { defineAdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import { defineCollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type { AdminCollectionField } from '#lib/admin/collections/collectionDescription.ts';

/**
 * The electoral structure in the Admin App: the elections, the constituency groups they are held in and the constituencies of those groups, each a described collection, and the one file that moves the three together.
 *
 * Colours, subtypes and custom data are moved by an import only.
 */

/** The fields that the three collections share. */
const SHARED_FIELDS = {
  name: { label: 'adminApp.structure.fields.name' },
  short_name: { label: 'adminApp.structure.fields.shortName' },
  info: { label: 'adminApp.structure.fields.info', multiline: true },
  sort_order: { label: 'adminApp.structure.fields.position', hint: 'adminApp.structure.fields.positionHint' },
  color: { label: 'adminApp.import.changes.fields.color' },
  subtype: { label: 'adminApp.import.changes.fields.subtype' },
  custom_data: { label: 'adminApp.import.changes.fields.customData' }
} as const satisfies Record<string, AdminCollectionField>;

/** The elections of a project. */
export const ELECTIONS = defineAdminCollection({
  format: STRUCTURE_FORMAT,
  name: 'elections',
  testId: 'admin-elections',
  permission: 'project.edit_structure',
  texts: {
    title: 'adminApp.structure.elections.title',
    intro: 'adminApp.structure.elections.intro',
    newTitle: 'adminApp.structure.elections.newTitle',
    editTitle: 'adminApp.structure.elections.editTitle',
    untitled: 'adminApp.structure.elections.untitled',
    kind: 'adminApp.structure.elections.kind',
    deleteBody: 'adminApp.structure.elections.deleteBody',
    deletion: {
      nominations: 'adminApp.structure.deletion.nominations',
      links: 'adminApp.structure.deletion.electionLinks',
      scopes: 'adminApp.structure.deletion.scopes',
      sole_scopes: 'adminApp.structure.deletion.sole'
    }
  },
  fields: {
    ...SHARED_FIELDS,
    election_start_date: {
      label: 'adminApp.structure.fields.startDate',
      hint: 'adminApp.structure.fields.startDateHint',
      misfit: 'adminApp.structure.fields.startAfterEnd'
    },
    election_date: { label: 'adminApp.structure.fields.date' },
    nomination_shape: {
      label: 'adminApp.structure.fields.shape',
      options: {
        organization_only: 'adminApp.structure.nominationShapes.organizationOnly',
        candidate_only: 'adminApp.structure.nominationShapes.candidateOnly',
        organization_list: 'adminApp.structure.nominationShapes.organizationList',
        organization_list_and_independents: 'adminApp.structure.nominationShapes.organizationListAndIndependents'
      },
      initial: DEFAULT_NOMINATION_SHAPE
    },
    multiple_rounds: { label: 'adminApp.structure.fields.multipleRounds' },
    current_round: {
      label: 'adminApp.structure.fields.currentRound',
      hint: 'adminApp.structure.fields.currentRoundHint',
      initial: 1
    },
    constituency_groups: {
      label: 'adminApp.structure.fields.groups',
      hint: 'adminApp.structure.fields.groupsHint'
    }
  },
  columns: ['name', 'election_date', 'nomination_shape', 'constituency_groups', 'external_id'],
  editor: [
    'name',
    'short_name',
    'info',
    'election_date',
    'election_start_date',
    'nomination_shape',
    'constituency_groups',
    'multiple_rounds',
    'current_round',
    'sort_order'
  ]
});

/** The constituency groups of a project. */
export const CONSTITUENCY_GROUPS = defineAdminCollection({
  format: STRUCTURE_FORMAT,
  name: 'constituency_groups',
  testId: 'admin-constituency-groups',
  permission: 'project.edit_structure',
  texts: {
    title: 'adminApp.structure.constituencyGroups.title',
    intro: 'adminApp.structure.constituencyGroups.intro',
    newTitle: 'adminApp.structure.constituencyGroups.newTitle',
    editTitle: 'adminApp.structure.constituencyGroups.editTitle',
    untitled: 'adminApp.structure.constituencyGroups.untitled',
    kind: 'adminApp.structure.constituencyGroups.kind',
    deleteBody: 'adminApp.structure.constituencyGroups.deleteBody',
    deletion: {
      links: 'adminApp.structure.deletion.groupLinks',
      constituencies: 'adminApp.structure.deletion.members',
      stranded_nominations: 'adminApp.structure.deletion.stranded'
    }
  },
  fields: {
    ...SHARED_FIELDS,
    constituencies: { label: 'adminApp.structure.fields.constituencies' }
  },
  columns: ['name', 'constituencies', 'external_id'],
  editor: ['name', 'short_name', 'info', 'constituencies', 'sort_order']
});

/** The constituencies of a project. */
export const CONSTITUENCIES = defineAdminCollection({
  format: STRUCTURE_FORMAT,
  name: 'constituencies',
  testId: 'admin-constituencies',
  permission: 'project.edit_structure',
  texts: {
    title: 'adminApp.structure.constituencies.title',
    intro: 'adminApp.structure.constituencies.intro',
    newTitle: 'adminApp.structure.constituencies.newTitle',
    editTitle: 'adminApp.structure.constituencies.editTitle',
    untitled: 'adminApp.structure.constituencies.untitled',
    kind: 'adminApp.structure.constituencies.kind',
    deleteBody: 'adminApp.structure.constituencies.deleteBody',
    deletion: {
      nominations: 'adminApp.structure.deletion.nominations',
      links: 'adminApp.structure.deletion.constituencyLinks',
      constituencies: 'adminApp.structure.deletion.nested',
      scopes: 'adminApp.structure.deletion.scopes',
      sole_scopes: 'adminApp.structure.deletion.sole'
    }
  },
  fields: {
    ...SHARED_FIELDS,
    keywords: { label: 'adminApp.structure.fields.keywords', hint: 'adminApp.structure.fields.keywordsHint' },
    parent: { label: 'adminApp.structure.fields.parent', hint: 'adminApp.structure.fields.parentHint' }
  },
  columns: ['name', 'parent', 'external_id'],
  editor: ['name', 'short_name', 'info', 'parent', 'keywords', 'sort_order']
});

/** The lists of the structure that are links between rows. */
export const STRUCTURE_LINK_KEYS: ReadonlyArray<string> = ['constituency_groups', 'constituencies'];

/** The export and import of the three collections in one file, offered on each one's list. */
export const STRUCTURE_TRANSFER = defineCollectionTransfer({
  format: STRUCTURE_FORMAT,
  collections: [ELECTIONS, CONSTITUENCY_GROUPS, CONSTITUENCIES],
  fileSlug: 'structure',
  rules: { linkKeys: STRUCTURE_LINK_KEYS },
  texts: {
    sentences: { exportScope: 'adminApp.structure.transfer.exportScope' },
    refusals: { cycle: 'adminApp.structure.transfer.cycle', nominations: 'adminApp.structure.transfer.nominations' }
  }
});
