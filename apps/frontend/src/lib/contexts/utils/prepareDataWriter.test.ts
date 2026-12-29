import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareDataWriter } from './prepareDataWriter';

/**
 * The browser writer is built for the page's project. That of a projectless page is built with a `null` project, for the session-only methods such a page calls.
 */
const { pageBox, createDataWriter, onSignOut } = vi.hoisted(() => ({
  pageBox: { page: { data: {} as { projectId?: string | null } } },
  createDataWriter: vi.fn(),
  onSignOut: vi.fn(() => () => undefined)
}));

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('$app/state', () => ({
  get page() {
    return pageBox.page;
  }
}));
vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter }));

afterEach(() => {
  pageBox.page = { data: {} };
  createDataWriter.mockReset();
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
