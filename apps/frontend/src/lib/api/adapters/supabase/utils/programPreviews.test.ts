import { describe, expect, it, vi } from 'vitest';
import { applyProgramPreview, previewingClient } from './programPreviews';
import { SupabaseAdminWriter } from '../adminWriter/supabaseAdminWriter';

vi.mock('@openvaa/app-shared', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  log: { error: vi.fn(), warn: vi.fn() }
}));

const PROJECT = '00000000-0000-0000-0000-000000000001';

const IMPORTED = { created: 2, updated: 1 };
const REST = { nominations: 0, invited: 0, codes: [] };

/** A client whose every call is answered the same. */
function clientOf(answer: { data?: unknown; error?: { code: string } | null }) {
  const rpc = vi.fn(() =>
    Object.assign(Promise.resolve({ data: null, error: null, ...answer }), { setHeader: vi.fn() })
  );
  return { rpc } as unknown as Parameters<typeof previewingClient>[0] & { rpc: typeof rpc };
}

function writerWith(client: ReturnType<typeof clientOf>) {
  const { client: previewing, preview } = previewingClient(client);
  return { writer: new SupabaseAdminWriter({ fetch, client: previewing, projectId: PROJECT } as never), preview };
}

describe('previewingClient', () => {
  it('previews an import, and answers what the import would', async () => {
    const client = clientOf({ data: { id: 'v-1', result: { ...IMPORTED, ...REST } } });
    const { writer, preview } = writerWith(client);
    const versions = [{ kind: 'election', external_id: 'e', updated_at: null }];
    const outcome = await writer.importProject({
      items: { elections: [{ external_id: 'e' }] },
      versions,
      confirmed: ['q']
    });
    expect(outcome).toMatchObject({ type: 'imported', ...IMPORTED });
    expect(preview).toEqual({ latest: { type: 'saved', id: 'v-1' } });
    expect(client.rpc).toHaveBeenCalledExactlyOnceWith('save_program_preview', {
      p_project_id: PROJECT,
      p_change: 'admin_import_project',
      p_arguments: { p_data: { elections: [{ external_id: 'e' }] }, p_versions: versions }
    });
  });

  it('previews both saves of settings', async () => {
    const client = clientOf({ data: { id: 'v-1', result: null } });
    const { writer } = writerWith(client);
    expect(await writer.saveAppSettings([], [])).toEqual({ type: 'saved' });
    expect(await writer.saveProjectSettings({}, {})).toEqual({ type: 'saved' });
    expect(client.rpc.mock.calls.map(([, args]: Array<unknown>) => (args as { p_change: string }).p_change)).toEqual([
      'admin_save_app_settings',
      'admin_save_project_settings'
    ]);
  });

  it('answers a refusal as the write would, and records what only a program is refused for', async () => {
    const refused = writerWith(clientOf({ error: { code: 'OV007' } }));
    expect(await refused.writer.saveAppSettings([], [])).toEqual({ type: 'changed' });
    expect(refused.preview).toEqual({ latest: undefined });
    const large = writerWith(clientOf({ error: { code: '54000' } }));
    expect(await large.writer.saveAppSettings([], [])).toEqual({ type: 'failure' });
    expect(large.preview).toEqual({ latest: { type: 'tooLarge' } });
    const opinions = writerWith(clientOf({ error: { code: 'OV024' } }));
    expect(await opinions.writer.importProject({ items: {}, versions: [], confirmed: [] })).toEqual({
      type: 'failure'
    });
    expect(opinions.preview).toEqual({ latest: { type: 'changesOpinions' } });
  });

  it('lets every other call go on, for the database to refuse', async () => {
    const client = clientOf({ error: { code: '42501' } });
    const { writer, preview } = writerWith(client);
    expect(await writer.saveTextOverrides({}, {})).toEqual({ type: 'forbidden' });
    expect(client.rpc).toHaveBeenCalledExactlyOnceWith('admin_save_text_overrides', expect.anything());
    expect(preview).toEqual({});
  });
});

describe('applyProgramPreview', () => {
  it('answers what was made', async () => {
    const client = clientOf({ data: { change: 'admin_import_project', result: { ...IMPORTED, ...REST } } });
    expect(await applyProgramPreview(client, PROJECT, 'v-1')).toEqual({
      type: 'applied',
      languages: false,
      counts: IMPORTED
    });
    expect(client.rpc).toHaveBeenCalledExactlyOnceWith('apply_program_preview', {
      p_project_id: PROJECT,
      p_preview_id: 'v-1'
    });
  });

  it('says that the languages were changed', async () => {
    const client = clientOf({ data: { change: 'admin_save_project_settings', result: null } });
    expect(await applyProgramPreview(client, PROJECT, 'v-1')).toEqual({
      type: 'applied',
      languages: true,
      counts: null
    });
  });

  it.each([
    ['P0002', 'gone'],
    ['OV007', 'changed'],
    ['OV012', 'changed'],
    ['23503', 'changed'],
    ['42501', 'forbidden'],
    ['57014', 'failure']
  ])('answers the refusal %s as %s', async (code, type) => {
    expect(await applyProgramPreview(clientOf({ error: { code } }), PROJECT, 'v-1')).toEqual({ type });
  });
});
