/**
 * The import of entities from a file to its commit: a sheet of candidates with their party, constituency and way of inviting becomes entities, nominations and invitations of one commit, and the same sheet over what it made changes nothing.
 */
import { ENTITY_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import { createImportSession, MAX_PAYLOAD_BYTES } from '#lib/admin/collections/import/importSession.svelte.ts';
import { writeXlsxBlob } from '#lib/admin/collections/import/xlsx.ts';
import { fakeAdminCommands, UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import { ENTITY_TRANSFER, ENTITY_TRANSFER_TEXTS } from './entityTransfer';
import { nominationKey } from './import/mergeNominations';
import type { CheckedReply, ImportStoredItem } from '#lib/admin/collections/import/importPlan.type.ts';
import type { FakeCommandRun } from '#lib/testing/fakeCommands.testUtils.ts';
import type { EntityImportContext } from './import/entityImportContext';

const VERSION = '2026-12-24T10:00:00+00:00';
const GREEN: ImportStoredItem = {
  item: { external_id: 'green', name: { en: 'Greens' }, confirmed: true },
  updated_at: VERSION
};
const CONTEXT: EntityImportContext = {
  elections: { council: { shape: 'organization_list', constituencies: ['north', 'south'], round: 1 } },
  questions: { q1: { type: 'singleChoiceOrdinal', choices: ['1', '2'], draft: false } },
  reached: { candidate: [], organization: [] },
  modes: { candidate: ['email', 'code'], organization: [] },
  mayConfirm: { entities: true, nominations: true },
  nominated: [],
  parties: {}
};

const HEADER = [
  'format_version',
  'kind',
  'external_id',
  'first_name',
  'last_name',
  'nominations.1.election',
  'nominations.1.constituency',
  'nominations.1.organization',
  'nominations.1.election_symbol',
  'invitation',
  'answers.q1'
];
const ROWS = [
  ['1', 'candidate', 'aino', 'Aino', 'Virtanen', 'council', 'north', 'green', '2', 'aino@example.test', '2'],
  ['1', 'candidate', 'otso', 'Otso', 'Niemi', 'council', 'south', 'green', '3', 'code', '']
];

/** What the project holds once `ROWS` are imported. */
const IMPORTED: Array<ImportStoredItem> = ROWS.map(
  ([, , external_id, first_name, last_name, election, constituency, organization, election_symbol, , answer]) => ({
    item: {
      external_id,
      first_name,
      last_name,
      nominations: [{ election, constituency, organization, election_symbol, election_round: 1 }],
      ...(answer ? { answers: { q1: { value: answer } } } : {})
    },
    updated_at: VERSION,
    records: { nominations: [{ id: `nomination-${external_id}`, updated_at: VERSION }] }
  })
);

function serving(
  candidates: Array<ImportStoredItem>,
  context: Partial<EntityImportContext> = {},
  factions: Array<ImportStoredItem> = []
) {
  const checked: CheckedReply = {
    type: 'checked',
    stored: {
      items: { organizations: [GREEN], candidates, factions, alliances: [] },
      references: { elections: { council: 'id-council' }, constituencies: { north: 'id-north', south: 'id-south' } },
      context: { ...CONTEXT, ...context }
    }
  };
  return sessionPosting(async () => ({ type: 'success', status: 200, data: checked }));
}

function sessionPosting(run: FakeCommandRun) {
  return createImportSession({
    description: ENTITY_TRANSFER,
    commands: fakeAdminCommands(run),
    locales: ['en', 'fi'],
    defaultLocale: 'en'
  });
}

/** A JSON file of the format's collections. */
function jsonOf(collections: Record<string, Array<object>>): File {
  const { format, version } = ENTITY_FORMAT;
  return new File([JSON.stringify({ format, version, ...collections })], 'entities.json');
}

async function fileOf(rows: Array<Array<string>>, extension: 'csv' | 'xlsx'): Promise<File> {
  const parts =
    extension === 'csv' ? [HEADER, ...rows].map((row) => row.join(',')).join('\n') : await writeXlsxBlob(HEADER, rows);
  return new File([parts], `candidates.${extension}`);
}

describe('a sheet of candidates', () => {
  it.each(['csv', 'xlsx'] as const)('becomes one commit, from %s', async (extension) => {
    const session = serving([]);
    await session.choose(await fileOf(ROWS, extension));
    expect(session.plan!.rows.map(({ outcome, issues, names }) => [outcome, issues, names.file])).toEqual([
      ['create', [], { en: 'Aino Virtanen' }],
      ['create', [], { en: 'Otso Niemi' }]
    ]);
    const { items } = session.plan!.commit!;
    const [aino, otso] = items.candidates;
    expect(aino).toMatchObject({
      external_id: 'aino',
      nominations: [
        {
          election: { external_id: 'council' },
          constituency: { external_id: 'north' },
          parent: { type: 'organization', external_id: 'green' },
          election_symbol: '2'
        }
      ],
      answers: { q1: { value: '2' } },
      invitation: { mode: 'email', email: 'aino@example.test' }
    });
    expect(otso).toMatchObject({ invitation: { mode: 'code' } });
    expect(otso).not.toHaveProperty('answers');
  });

  it('changes nothing the second time, and says that the invitations are left out', async () => {
    const session = serving(IMPORTED, { reached: { candidate: ['aino', 'otso'], organization: [] } });
    await session.choose(await fileOf(ROWS, 'csv'));
    expect(session.plan!.rows.map(({ outcome }) => outcome)).toEqual(['unchanged', 'unchanged']);
    expect(session.plan!.fileNotices).toContainEqual({ code: 'invitationsSkipped', params: { count: 2 } });
    expect(session.commitReason).toEqual({ kind: 'nothing' });
  });

  it('writes only the nomination that changed, over its own version', async () => {
    const session = serving(IMPORTED);
    const [aino] = ROWS;
    await session.choose(await fileOf([aino.with(8, '7').with(9, '')], 'csv'));
    const { items, versions } = session.plan!.commit!;
    expect(items.candidates).toEqual([
      {
        external_id: 'aino',
        nominations: [expect.objectContaining({ id: 'nomination-aino', updated_at: VERSION, election_symbol: '7' })]
      }
    ]);
    expect(versions).toContainEqual({ kind: 'nomination', id: 'nomination-aino', updated_at: VERSION });
  });

  it.each<[string, number, string, Partial<EntityImportContext>]>([
    ['invalid_invitation', 9, 'someone', {}],
    ['invitation_code_off', 9, 'code', { modes: { candidate: ['email'], organization: [] } }],
    ['invalid_answer', 10, '5', {}],
    ['unresolved_reference', 7, 'nobody', {}]
  ])('names the cell of %s and leaves nothing to commit', async (code, cell, value, context) => {
    const session = serving([], context);
    await session.choose(await fileOf([ROWS[0].with(cell, value)], 'csv'));
    expect(session.plan!.rows[0].issues).toEqual([expect.objectContaining({ code, row: 1, column: HEADER[cell] })]);
    expect(session.commitReason).not.toBeNull();
  });
});

describe('the message of an answer outside a limit', () => {
  it('names the limits, with a dash for the one that is not set', () => {
    const { params } = ENTITY_TRANSFER_TEXTS.issues.answer_outside_limit;
    expect(params({ code: 'answer_outside_limit', path: ['age'], params: { id: 'age', max: 79 } })).toEqual({
      id: 'age',
      min: '–',
      max: 79
    });
  });
});

describe('the parents an import creates a nomination for', () => {
  const NORTH = { election: 'council', constituency: 'north' };

  function parentsNamed(session: ReturnType<typeof serving>): unknown {
    return session.plan!.fileNotices.find(({ code }) => code === 'parentsCreated')?.params;
  }

  it('names a party that nothing nominates, once', async () => {
    const session = serving([]);
    await session.choose(await fileOf([ROWS[0], ROWS[0].with(2, 'otso')], 'csv'));
    expect(parentsNamed(session)).toEqual({ count: 1, ids: ['green'] });
  });

  it('names no party that the project or the file itself nominates there', async () => {
    const stored = serving([], { nominated: [nominationKey('organization', 'green', NORTH)] });
    await stored.choose(await fileOf([ROWS[0]], 'csv'));
    expect(parentsNamed(stored)).toBeUndefined();

    const inFile = serving([]);
    await inFile.choose(
      jsonOf({
        organizations: [{ external_id: 'green', nominations: [NORTH] }],
        candidates: [
          {
            external_id: 'aino',
            first_name: 'Aino',
            last_name: 'V',
            nominations: [{ ...NORTH, organization: 'green' }]
          }
        ]
      })
    );
    expect(inFile.plan!.summary).toMatchObject({ errors: 0, create: 1, update: 1 });
    expect(parentsNamed(inFile)).toBeUndefined();
  });

  it('names the party of a faction that a candidate asks for as well', async () => {
    const reds = { item: { external_id: 'reds', name: { en: 'Reds' }, organization: 'green' }, updated_at: VERSION };
    const session = serving([], { parties: { reds: 'green' } }, [reds]);
    await session.choose(
      jsonOf({
        candidates: [
          { external_id: 'aino', first_name: 'Aino', last_name: 'V', nominations: [{ ...NORTH, faction: 'reds' }] }
        ]
      })
    );
    expect(session.plan!.rows[0].issues).toEqual([]);
    expect(parentsNamed(session)).toEqual({ count: 2, ids: ['reds', 'green'] });
  });
});

describe('the answers a commit writes', () => {
  it('leaves out one whose comment is the stored text in another form', async () => {
    const stored: ImportStoredItem = {
      item: {
        external_id: 'aino',
        first_name: 'Aino',
        last_name: 'V',
        answers: { q1: { value: '1', info: 'Because' } }
      },
      updated_at: VERSION
    };
    const session = serving([stored]);
    await session.choose(
      jsonOf({
        candidates: [
          { external_id: 'aino', last_name: 'Virtanen', answers: { q1: { value: '1', info: { en: 'Because' } } } }
        ]
      })
    );
    expect(session.plan!.commit!.items.candidates).toEqual([{ external_id: 'aino', last_name: 'Virtanen' }]);
  });
});

describe('the size of what is posted', () => {
  it('is within the limit of the server for the largest number of rows, each with 60 answers', async () => {
    const questions = Array.from({ length: 60 }, (_, i) => `question-${String(i).padStart(2, '0')}`);
    const header = [
      'format_version',
      'kind',
      'external_id',
      'first_name',
      'last_name',
      ...questions.map((id) => `answers.${id}`)
    ];
    const rows = Array.from({ length: 5000 }, (_, i) => [
      '1',
      'candidate',
      `c-${i}`,
      'Aino',
      'Virtanen',
      ...questions.map(() => '2')
    ]);
    const post = vi.fn<FakeCommandRun>(() => UNANSWERED);
    const session = sessionPosting(post);
    await session.choose(new File([[header, ...rows].map((row) => row.join(',')).join('\n')], 'candidates.csv'));
    expect(session.fileError).toBeNull();
    expect(post).toHaveBeenCalledOnce();
    expect(JSON.stringify(post.mock.calls[0][1]).length).toBeLessThan(MAX_PAYLOAD_BYTES);
  }, 60_000);
});
