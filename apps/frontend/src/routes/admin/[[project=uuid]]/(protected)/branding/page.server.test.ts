/**
 * The branding route's load: it passes an admitted caller to the branding load and answers anyone else without a call.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const writer = { projectId: '00000000-0000-4000-8000-0000000000aa' };
  return {
    writer,
    createAdminWriter: vi.fn(() => writer),
    loadBranding: vi.fn()
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));

vi.mock('#lib/server/branding/loadBranding.ts', () => ({ loadBranding: mocks.loadBranding }));

const { load } = await import('./+page.server');

beforeEach(() => {
  for (const mock of Object.values(mocks)) if (typeof mock === 'function') mock.mockReset();
  mocks.createAdminWriter.mockImplementation(() => mocks.writer);
});

describe('the branding load', () => {
  it('answers a caller the layout does not admit with mayEdit false and makes no call', async () => {
    const event = { fetch, locals: {}, parent: async () => ({ admitted: false }) };
    expect(await load(event as unknown as Parameters<typeof load>[0])).toEqual({ mayEdit: false, loadFailed: false });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.loadBranding).not.toHaveBeenCalled();
  });

  it('answers what the branding load answers for an admitted caller', async () => {
    const data = { mayEdit: true, loadFailed: true };
    mocks.loadBranding.mockResolvedValue(data);
    const event = { fetch, locals: {}, parent: async () => ({ admitted: true }) };
    expect(await load(event as unknown as Parameters<typeof load>[0])).toBe(data);
    expect(mocks.loadBranding).toHaveBeenCalledWith(expect.objectContaining({ writer: mocks.writer }));
  });
});
