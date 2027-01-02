/**
 * The writer's calls that set nominations and invite people: the arguments each function is given, and what each answer and refusal becomes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { NominationInput } from '@openvaa/app-shared';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

const ID = '00000000-0000-4000-8000-00000000a001';
const OTHER = '00000000-0000-4000-8000-00000000a002';
const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NOMINATION: NominationInput = {
  election_id: ID,
  constituency_id: OTHER,
  election_symbol: '7',
  parent: { kind: 'none' }
};

afterEach(() => vi.restoreAllMocks());

function writerAnswering(data: unknown, code?: string) {
  const rpc = vi.fn(async (_name: string, _args: unknown) => ({ data, error: code ? { code } : null }));
  const writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  return { writer, rpc };
}

describe('saveNomination', () => {
  it('names the stored nomination and its version only for an edit', async () => {
    const { writer, rpc } = writerAnswering({ id: OTHER, updated_at: VERSION, parents_created: 1 });
    expect(await writer.saveNomination('candidate', ID, NOMINATION)).toEqual({
      type: 'saved',
      id: OTHER,
      parentsCreated: 1
    });
    const added = {
      p_project_id: TEST_PROJECT_ID,
      p_entity_type: 'candidate',
      p_entity_id: ID,
      p_nomination: NOMINATION
    };
    expect(rpc).toHaveBeenLastCalledWith('admin_save_nomination', added);
    await writer.saveNomination('candidate', ID, NOMINATION, { id: OTHER, version: VERSION });
    expect(rpc).toHaveBeenLastCalledWith('admin_save_nomination', {
      ...added,
      p_id: OTHER,
      p_expected_version: VERSION
    });
  });

  it.each([
    ['OV007', 'changed'],
    ['P0002', 'not-found'],
    ['OV008', 'parent-required'],
    ['OV016', 'shape'],
    ['OV018', 'parent-unconfirmed'],
    ['OV029', 'invalid'],
    ['OV005', 'listed'],
    ['OV019', 'confirmed-under'],
    ['23505', 'duplicate'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    expect(await writerAnswering(null, code).writer.saveNomination('candidate', ID, NOMINATION)).toEqual({ type });
  });

  it('fails on an answer it does not know', async () => {
    expect(await writerAnswering({ id: ID }).writer.saveNomination('candidate', ID, NOMINATION)).toEqual({
      type: 'failure'
    });
  });
});

describe('createContestant', () => {
  const VALUES = { first_name: 'Aino', last_name: 'Example' };
  const CREATED = { id: ID, updated_at: VERSION, code: null, parents_created: 0 };

  it('sends the values with the nomination and the invitation, and answers the id and the code', async () => {
    const { writer, rpc } = writerAnswering({ ...CREATED, code: 'ABCD' });
    expect(await writer.createContestant('candidates', VALUES, NOMINATION, { mode: 'code' })).toEqual({
      type: 'created',
      id: ID,
      code: 'ABCD'
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith('admin_create_contestant', {
      p_project_id: TEST_PROJECT_ID,
      p_collection: 'candidates',
      p_values: VALUES,
      p_nomination: NOMINATION,
      p_invitation: { mode: 'code' }
    });
  });

  it('leaves out the nomination and the invitation it is not given', async () => {
    const { writer, rpc } = writerAnswering(CREATED);
    expect(await writer.createContestant('organizations', VALUES, null, null)).toEqual({
      type: 'created',
      id: ID,
      code: null
    });
    expect(rpc).toHaveBeenCalledWith(
      'admin_create_contestant',
      expect.objectContaining({ p_collection: 'organizations', p_nomination: undefined, p_invitation: undefined })
    );
  });

  it.each([
    ['23505', 'duplicate'],
    ['OV008', 'parent-required'],
    ['OV016', 'shape'],
    ['OV018', 'parent-unconfirmed'],
    ['OV029', 'invalid'],
    ['OV017', 'mode'],
    ['OV112', 'contestant-limit'],
    ['42501', 'forbidden'],
    ['22023', 'invalid'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    const { writer } = writerAnswering(null, code);
    expect(await writer.createContestant('candidates', VALUES, NOMINATION, null)).toEqual({ type });
  });

  it('fails on an answer it does not know, and never logs its code', async () => {
    const written: Array<unknown> = [];
    for (const method of ['log', 'info', 'warn', 'error'] as const)
      vi.spyOn(console, method).mockImplementation((...args) => void written.push(...args));
    const { writer } = writerAnswering({ ...CREATED, extra: 1, code: 'SECRET-CODE' });
    expect(await writer.createContestant('candidates', VALUES, null, { mode: 'code' })).toEqual({ type: 'failure' });
    expect(JSON.stringify(written)).not.toContain('SECRET-CODE');
  });
});

describe('createCodes', () => {
  const CREATED = { id: ID, outcome: 'created', invitation_id: OTHER, code: 'ABCD' };
  const LEFT_OUT = { id: OTHER, outcome: 'account', invitation_id: null, code: null };

  it('answers one outcome per entity', async () => {
    const { writer, rpc } = writerAnswering([CREATED, LEFT_OUT]);
    expect(await writer.createCodes('candidate', [ID, OTHER], 'skip')).toEqual({
      type: 'success',
      codes: [CREATED, LEFT_OUT]
    });
    expect(rpc).toHaveBeenCalledWith('admin_create_codes', expect.objectContaining({ p_project_id: TEST_PROJECT_ID }));
  });

  it('names a refused way of registering, and never logs a code it could not read', async () => {
    expect(await writerAnswering(null, 'OV017').writer.createCodes('candidate', [ID], 'skip')).toEqual({
      type: 'mode'
    });
    const written: Array<unknown> = [];
    for (const method of ['log', 'info', 'warn', 'error'] as const)
      vi.spyOn(console, method).mockImplementation((...args) => void written.push(...args));
    expect(
      await writerAnswering([{ ...CREATED, extra: 1, code: 'SECRET-CODE' }]).writer.createCodes(
        'candidate',
        [ID],
        'skip'
      )
    ).toEqual({ type: 'failure' });
    expect(JSON.stringify(written)).not.toContain('SECRET-CODE');
  });
});

describe('getInvitationAudience', () => {
  it('answers the counts', async () => {
    const audience = { entities: 3, accounts: 1, codes: 1, emails: 1, addresses: 2 };
    expect(await writerAnswering(audience).writer.getInvitationAudience('candidate', [ID])).toEqual({
      type: 'success',
      audience
    });
  });
});
