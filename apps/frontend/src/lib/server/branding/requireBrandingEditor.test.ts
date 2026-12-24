/**
 * The branding gate: the Admin App's shared admin decision first, then the `app_settings` table's own permission, each refusal answered as `forbidden` with the status the caller's case calls for.
 *
 * @vitest-environment node
 */
import { configureLogger } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LogRecord } from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const callerMayOnProject = vi.fn();
  return {
    callerMayOnProject,
    requireAdminAction: vi.fn(),
    createAdminWriter: vi.fn(() => ({ callerMayOnProject }))
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/admin/requireAdminAction.ts', () => ({ requireAdminAction: mocks.requireAdminAction }));

const { requireBrandingEditor } = await import('./requireBrandingEditor');

const EVENT = { fetch, locals: {} } as unknown as Parameters<typeof requireBrandingEditor>[0];

beforeEach(() => {
  mocks.callerMayOnProject.mockReset();
  mocks.requireAdminAction.mockReset();
  mocks.createAdminWriter.mockClear();
});

describe('requireBrandingEditor', () => {
  it('answers 401 forbidden for a caller with no session, without asking the permission', async () => {
    mocks.requireAdminAction.mockResolvedValue({
      status: 401,
      data: { type: 'error', error: 'Authentication required' }
    });
    expect(await requireBrandingEditor(EVENT)).toMatchObject({ status: 401, data: { type: 'forbidden' } });
    expect(mocks.callerMayOnProject).not.toHaveBeenCalled();
  });

  it('answers 403 forbidden for a caller the admin decision refuses, without asking the permission', async () => {
    mocks.requireAdminAction.mockResolvedValue({
      status: 403,
      data: { type: 'error', error: 'Administrator access required' }
    });
    expect(await requireBrandingEditor(EVENT)).toMatchObject({ status: 403, data: { type: 'forbidden' } });
    expect(mocks.callerMayOnProject).not.toHaveBeenCalled();
  });

  it('asks project.edit_app_settings of an admitted admin and answers 403 when it is not held', async () => {
    mocks.requireAdminAction.mockResolvedValue(undefined);
    mocks.callerMayOnProject.mockResolvedValue(false);
    expect(await requireBrandingEditor(EVENT)).toMatchObject({ status: 403, data: { type: 'forbidden' } });
    expect(mocks.callerMayOnProject).toHaveBeenCalledWith('project.edit_app_settings');
  });

  it('answers 403 when the permission cannot be asked, and logs it', async () => {
    mocks.requireAdminAction.mockResolvedValue(undefined);
    mocks.callerMayOnProject.mockRejectedValue(new Error('network'));
    const records: Array<LogRecord> = [];
    configureLogger({ level: 'error', sink: (record) => records.push(record) });
    try {
      expect(await requireBrandingEditor(EVENT)).toMatchObject({ status: 403, data: { type: 'forbidden' } });
    } finally {
      configureLogger({ level: 'silent', sink: undefined });
    }
    expect(records).toMatchObject([{ severityText: 'ERROR', attributes: { call: 'user_can' } }]);
  });

  it('admits a holder of the permission', async () => {
    mocks.requireAdminAction.mockResolvedValue(undefined);
    mocks.callerMayOnProject.mockResolvedValue(true);
    expect(await requireBrandingEditor(EVENT)).toBeUndefined();
  });
});
