import { defineInterchangeCollection, defineInterchangeFormat, interchangeFields as field } from '@openvaa/app-shared';
import { vi } from 'vitest';
import { defineAdminCollection } from '../collectionDescription';
import { defineCollectionTransfer } from '../collectionTransfer';
import type { CollectionRow } from '#lib/api/adminWriter.ts';
import type { CollectionWriter } from '#lib/server/admin/collectionPages.ts';

/**
 * A collection made up for the tests, with a field of every type the editor has a control for. It borrows the name of a real table, whose columns it does not have.
 */

export const STATUS = { Open: 'open', Closed: 'closed' } as const;

export const SAMPLE_FORMAT = defineInterchangeFormat({
  format: 'openvaa-sample',
  version: 1,
  collections: {
    alliances: defineInterchangeCollection({
      kind: 'sample',
      fields: {
        external_id: field.externalId(),
        name: field.required(field.localized()),
        note: field.text(),
        status: field.kept(field.choice(STATUS)),
        moods: field.choiceList(STATUS),
        active: field.boolean(),
        seats: field.integer(),
        founded: field.date(),
        home: field.reference('constituencies', 'home_id'),
        regions: field.referenceList('constituencies', 'region_ids'),
        shade: field.color(),
        custom_data: field.object()
      }
    })
  }
});

const OPTIONS = {
  open: 'adminApp.questions.status.visible',
  closed: 'adminApp.questions.status.draft'
} as const;

export const SAMPLES = defineAdminCollection({
  format: SAMPLE_FORMAT,
  name: 'alliances',
  testId: 'admin-samples',
  permission: 'project.edit_entities',
  texts: {
    title: 'adminApp.questions.title',
    newTitle: 'adminApp.questions.category.newTitle',
    editTitle: 'adminApp.collections.editor.deleteTitle',
    untitled: 'adminApp.questions.category.untitled',
    deleteBody: 'adminApp.questions.errors.writeFailed',
    kind: 'adminApp.import.row.kindCategory',
    deletion: {
      nominations: 'adminApp.structure.deletion.nominations',
      links: 'adminApp.structure.deletion.constituencyLinks'
    }
  },
  fields: {
    name: { label: 'adminApp.questions.fields.name' },
    note: { label: 'adminApp.questions.fields.info', maxLength: 10 },
    status: { label: 'adminApp.questions.filters.status', options: OPTIONS },
    moods: { label: 'adminApp.questions.fields.entityTypes', options: OPTIONS },
    active: { label: 'adminApp.questions.editor.fields.required' },
    seats: { label: 'adminApp.import.changes.fields.sortOrder' },
    founded: { label: 'adminApp.import.changes.fields.electionRounds' },
    home: { label: 'adminApp.common.filters.constituency' },
    regions: { label: 'adminApp.questions.fields.constituencies' },
    shade: { label: 'common.color' },
    custom_data: { label: 'adminApp.import.changes.fields.customData' }
  },
  columns: ['name', 'seats', 'founded', 'status', 'home', 'regions', 'external_id'],
  editor: ['name', 'note', 'status', 'moods', 'active', 'seats', 'founded', 'home', 'regions', 'shade']
});

export const SAMPLE_TRANSFER = defineCollectionTransfer({
  format: SAMPLE_FORMAT,
  collections: [SAMPLES],
  fileSlug: 'structure'
});

export const NORTH = '00000000-0000-4000-8000-00000000c001';
export const SOUTH = '00000000-0000-4000-8000-00000000c002';
export const ROW_1 = '00000000-0000-4000-8000-00000000a001';
export const ROW_2 = '00000000-0000-4000-8000-00000000a002';
export const VERSION_1 = '2026-12-14T10:00:00.123456+00:00';
export const VERSION_2 = '2026-12-14T11:00:00.123456+00:00';

/** The stored rows: one with every value set, and one with only its name. */
export function sampleRows(): Array<CollectionRow> {
  return [
    {
      id: ROW_1,
      external_id: 'sample-1',
      updated_at: VERSION_1,
      name: { en: 'Birch', fi: 'Koivu', de: 'Birke' },
      note: 'Tall',
      status: 'open',
      moods: ['open'],
      active: true,
      seats: 12,
      founded: '2020-02-03',
      home_id: SOUTH,
      region_ids: [NORTH, SOUTH],
      shade: { normal: '#112233', dark: '#445566' },
      custom_data: null,
      image: null
    },
    {
      id: ROW_2,
      external_id: 'sample-2',
      updated_at: VERSION_2,
      name: { en: 'Alder' },
      note: null,
      status: 'closed',
      moods: null,
      active: null,
      seats: null,
      founded: null,
      home_id: null,
      region_ids: null,
      shade: null,
      custom_data: null,
      image: { path: 'a.png' }
    }
  ];
}

/** The rows the samples refer to. */
export function sampleConstituencies(): Array<CollectionRow> {
  return [
    { id: NORTH, external_id: 'north', updated_at: VERSION_1, name: { en: 'North' } },
    { id: SOUTH, external_id: 'south', updated_at: VERSION_1, name: { en: 'South' } }
  ];
}

/** What deleting a sample would do. */
export const SAMPLE_DELETION = {
  nominations: 2,
  links: 1,
  constituencies: 0,
  scopes: 0,
  stranded_nominations: 0,
  sole_scopes: 0
};

/** A writer over `rows` whose writes succeed. */
export function fakeWriter(rows: Array<CollectionRow> = sampleRows()) {
  return {
    listCollectionRows: vi.fn<CollectionWriter['listCollectionRows']>(async (table) => ({
      type: 'success',
      rows: table === 'alliances' ? rows : sampleConstituencies()
    })),
    getCollectionRow: vi.fn<CollectionWriter['getCollectionRow']>(async (_table, id) => {
      const row = rows.find((candidate) => candidate.id === id);
      return row ? { type: 'success', row } : { type: 'not-found' };
    }),
    createCollectionRow: vi.fn<CollectionWriter['createCollectionRow']>(async () => ({ type: 'created', id: 'new' })),
    saveCollectionRow: vi.fn<CollectionWriter['saveCollectionRow']>(async () => ({
      type: 'saved',
      version: VERSION_2
    })),
    deleteCollectionRow: vi.fn<CollectionWriter['deleteCollectionRow']>(async () => ({ type: 'deleted' })),
    getRowDeletion: vi.fn<CollectionWriter['getRowDeletion']>(async () => ({
      type: 'success',
      deletion: SAMPLE_DELETION
    })),
    getVoterVisibility: vi.fn<CollectionWriter['getVoterVisibility']>(async () => ({
      type: 'success',
      visibility: { open: true, nomination: 'shown' }
    })),
    getNominationPanel: vi.fn<CollectionWriter['getNominationPanel']>(async () => ({
      type: 'success',
      nominations: []
    })),
    storedImageUrl: vi.fn<CollectionWriter['storedImageUrl']>((stored) =>
      stored && typeof stored === 'object' && 'path' in stored ? `/storage/${stored.path}` : null
    ),
    listNominationNames: vi.fn<CollectionWriter['listNominationNames']>(async (ids) => ({
      type: 'success',
      nominations: ids.map((id) => ({ id, name: `Nominee ${id}`, constituency: { en: 'North' } }))
    })),
    getProjectName: vi.fn<CollectionWriter['getProjectName']>(async () => 'Sample project')
  };
}
