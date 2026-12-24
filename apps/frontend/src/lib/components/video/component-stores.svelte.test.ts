/**
 * Unit tests for the viewer's video preferences kept on the device: every read and write goes through the sanitiser.
 */
import { staticSettings } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'video-viewerPreferences';

/** Import the store module afresh, as it loads in the browser. */
async function importStores() {
  vi.doMock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
  return import('./component-stores.svelte');
}

/** The stored value of the preferences, unwrapped from its versioned envelope. */
function storedData(): unknown {
  return JSON.parse(localStorage.getItem(KEY) ?? 'null')?.data;
}

describe('videoViewerPreferences', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  afterEach(() => {
    vi.doUnmock('$app/env');
    localStorage.clear();
  });

  it('reads a tampered stored member back as its default', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: staticSettings.appVersion.version,
        data: { captionSize: '150', captionColor: 'red;}', captionBackground: 'solid', playbackRate: 1 }
      })
    );
    const { readVideoViewerPreferences } = await importStores();
    expect(readVideoViewerPreferences()).toStrictEqual({
      captionSize: '150',
      captionColor: 'white',
      captionBackground: 'solid',
      playbackRate: 1
    });
  });

  it('stores nothing until a preference is written', async () => {
    const { readVideoViewerPreferences, writeVideoViewerPreferences } = await importStores();
    readVideoViewerPreferences();
    expect(localStorage.getItem(KEY)).toBeNull();
    writeVideoViewerPreferences({ captionSize: '150' });
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });

  it('persists a written member and reads it back', async () => {
    const { readVideoViewerPreferences, writeVideoViewerPreferences } = await importStores();
    writeVideoViewerPreferences({ playbackRate: 1.5 });
    expect(readVideoViewerPreferences().playbackRate).toBe(1.5);
    expect(storedData()).toMatchObject({ playbackRate: 1.5 });
  });

  it('stores the default in place of an invalid written member', async () => {
    const { readVideoViewerPreferences, writeVideoViewerPreferences } = await importStores();
    writeVideoViewerPreferences({ playbackRate: 1.5 });
    writeVideoViewerPreferences({ playbackRate: 3 as never });
    expect(readVideoViewerPreferences().playbackRate).toBe(1);
    expect(storedData()).toMatchObject({ playbackRate: 1 });
  });
});
