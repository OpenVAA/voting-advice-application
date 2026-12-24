import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareAdminWriter } from './prepareAdminWriter';
import { prepareDataWriter } from './prepareDataWriter';

/**
 * The browser writers are built for the page's project. The data writer of a projectless page is built with a `null` project, for the session-only methods a projectless page calls; the admin writer requires a project.
 */
const { pageBox, createDataWriter, createAdminWriter, onSignOut } = vi.hoisted(() => ({
  pageBox: { page: { data: {} as { projectId?: string | null } } },
  createDataWriter: vi.fn(),
  createAdminWriter: vi.fn(),
  onSignOut: vi.fn(() => () => undefined)
}));

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('$app/state', () => ({
  get page() {
    return pageBox.page;
  }
}));
vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter }));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter }));

afterEach(() => {
  pageBox.page = { data: {} };
  createDataWriter.mockReset();
  createAdminWriter.mockReset();
  onSignOut.mockClear();
});

describe('prepareDataWriter', () => {
  it('builds the writer for the page’s project', () => {
    pageBox.page.data.projectId = 'P';
    prepareDataWriter();
    expect(createDataWriter).toHaveBeenCalledWith({ fetch, browser: true, projectId: 'P' });
  });

  it('builds a session-only writer on a projectless page, which registers a sign-out handler', () => {
    pageBox.page.data.projectId = null;
    createDataWriter.mockReturnValue({ onSignOut });

    const writer = prepareDataWriter();
    const handler = vi.fn();
    writer.onSignOut(handler);

    expect(createDataWriter).toHaveBeenCalledWith({ fetch, browser: true, projectId: null });
    expect(onSignOut).toHaveBeenCalledWith(handler);
  });
});

describe('prepareAdminWriter', () => {
  it('builds the writer for the page’s project', () => {
    pageBox.page.data.projectId = 'P';
    prepareAdminWriter();
    expect(createAdminWriter).toHaveBeenCalledWith({ fetch, browser: true, projectId: 'P' });
  });

  it('throws on a projectless page, building nothing', () => {
    pageBox.page.data.projectId = null;
    expect(() => prepareAdminWriter()).toThrow('No project on this page');
    expect(createAdminWriter).not.toHaveBeenCalled();
  });
});
