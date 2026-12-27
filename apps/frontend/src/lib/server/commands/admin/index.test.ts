/**
 * What the Admin App's Commands do beyond the functions they call: a transfer is written by the writer's method for its name, a change of the project's languages is read anew by the next request, and a branding action works on the writer's own project and keeps its status.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_COMMANDS } from '#lib/commands/admin/index.ts';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';
import { listCommandsForPrograms, PREVIEWED_COMMANDS } from './index';

const mocks = vi.hoisted(() => ({
  commitImport: vi.fn(),
  saveSettings: vi.fn(),
  saveColors: vi.fn(),
  forget: vi.fn()
}));
vi.mock('#lib/server/admin/transferPages.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  commitImport: mocks.commitImport
}));
vi.mock('#lib/server/admin/settingsPages.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  saveSettings: mocks.saveSettings
}));
vi.mock('#lib/server/branding/brandingActions.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  saveColors: mocks.saveColors
}));
vi.mock('#lib/server/i18n/projectLocales.ts', () => ({ projectLocales: { forget: mocks.forget } }));

const PROJECT = '00000000-0000-4000-8000-0000000000aa';

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('commitImport', () => {
  const commit = { items: [{ external_id: 'a' }], versions: [{ external_id: 'a' }], confirmed: ['a'] };

  it.each([
    ['structure', 'importStructure', [commit.items, commit.versions]],
    ['questions', 'importQuestions', [commit.items, commit.versions, { confirmed: true }]],
    ['entities', 'importEntities', [commit]],
    ['project', 'importProject', [commit]]
  ])('writes the transfer %s with %s', async (transfer, method, args) => {
    mocks.commitImport.mockImplementation(async (...given) => {
      await given[4](commit);
      return { type: 'imported' };
    });
    const writer = { [method]: vi.fn() };
    const payload = { transfer, patch: {}, versions: [], confirmed: [] };
    expect(await runTestCommand('commitImport', payload, { writer })).toMatchObject({ data: { type: 'imported' } });
    expect(writer[method]).toHaveBeenCalledExactlyOnceWith(...args);
  });

  it('refuses a transfer there is none of', async () => {
    const payload = { transfer: 'users', patch: {}, versions: [], confirmed: [] };
    expect(await runTestCommand('commitImport', payload)).toMatchObject({ status: 400 });
    expect(mocks.commitImport).not.toHaveBeenCalled();
  });
});

describe('saveSettings', () => {
  const payload = { group: 'languages', values: {}, expectedVersion: '[]' };
  const locals = { projectId: PROJECT } as App.Locals;

  it('has the next request read the languages anew only when they changed', async () => {
    mocks.saveSettings.mockResolvedValue({ type: 'saved' });
    await runTestCommand('saveSettings', payload, { locals });
    expect(mocks.forget).not.toHaveBeenCalled();
    mocks.saveSettings.mockResolvedValue({ type: 'saved', routing: {} });
    await runTestCommand('saveSettings', payload, { locals });
    expect(mocks.forget).toHaveBeenCalledExactlyOnceWith(PROJECT);
  });

  it('refuses stored values that are not JSON', async () => {
    const wrong = { ...payload, expectedVersion: '{' };
    expect(await runTestCommand('saveSettings', wrong, { locals })).toMatchObject({ status: 400 });
    expect(mocks.saveSettings).not.toHaveBeenCalled();
  });
});

describe('a Command on the branding', () => {
  const light = {
    primary: '#2546a8',
    secondary: '#666666',
    accent: '#a82525',
    neutral: '#333333',
    'base-100': '#ffffff',
    warning: '#a82525'
  };
  const payload = { theme: { light }, expectedVersion: null };
  const writer = { projectId: PROJECT };

  it("works on the writer's project and answers its data", async () => {
    mocks.saveColors.mockResolvedValue({ ok: true, data: { type: 'saved', notice: 'colorsSaved', version: 'v2' } });
    expect(await runTestCommand('saveColors', payload, { writer })).toMatchObject({ data: { version: 'v2' } });
    expect(mocks.saveColors).toHaveBeenCalledWith({ writer, projectId: PROJECT }, payload);
  });

  it('keeps the status of a refusal', async () => {
    mocks.saveColors.mockResolvedValue({ ok: false, status: 409, data: { type: 'changed' } });
    expect(await runTestCommand('saveColors', payload, { writer })).toEqual({
      type: 'failure',
      status: 409,
      data: { type: 'changed' }
    });
  });
});

describe('listCommandsForPrograms', () => {
  it('names the Commands a program may be given, and none that it may not', () => {
    const named = new Set<string>(listCommandsForPrograms().map(({ name }) => name));
    for (const [name, { programUse }] of Object.entries(ADMIN_COMMANDS))
      expect(named.has(name), name).toBe(programUse.tool);
  });

  it('names no Command that changes something but those a program can preview', () => {
    const changing = listCommandsForPrograms().filter(({ effect }) => effect !== 'read');
    expect(changing.map(({ name }) => name).sort()).toEqual([...PREVIEWED_COMMANDS].sort());
  });
});
