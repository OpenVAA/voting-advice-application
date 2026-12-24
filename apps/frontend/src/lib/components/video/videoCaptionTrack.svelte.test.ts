import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VideoCaptionTrack } from './videoCaptionTrack.svelte';
import type * as ReporterModule from '#lib/clientErrors/reporter.ts';
import type { VideoCaptionTrackInput } from './videoCaptionTrack.svelte';

vi.mock('#lib/clientErrors/reporter.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ReporterModule>()),
  reportCaughtError: vi.fn()
}));

const VTT = 'WEBVTT\n\n00:00.000 --> 00:05.000\nA cue\n';

const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
const revoke = vi.fn();

beforeEach(() => {
  revoke.mockClear();
  URL.createObjectURL = () => 'blob:test/0';
  URL.revokeObjectURL = revoke;
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response(VTT)));
});

afterEach(() => {
  URL.createObjectURL = original.create;
  URL.revokeObjectURL = original.revoke;
  vi.restoreAllMocks();
});

/** A caption track over a player state the test can change. */
function setUp(state: Partial<VideoCaptionTrackInput> = {}): {
  input: VideoCaptionTrackInput;
  captionTrack: VideoCaptionTrack;
} {
  const input: VideoCaptionTrackInput = {
    captions: { src: '/a.vtt', lang: 'en' },
    noSpeech: undefined,
    loadToken: 1,
    ...state
  };
  return { input, captionTrack: new VideoCaptionTrack(() => input) };
}

/** A `<track>` with a `TextTrack` stand-in, which jsdom does not implement. */
function trackElement(): HTMLTrackElement {
  const element = document.createElement('track');
  Object.defineProperty(element, 'track', { value: { mode: 'disabled' } });
  return element;
}

describe('VideoCaptionTrack', () => {
  it('offers the cues and a native track file once loaded, and drops both when cleared', async () => {
    const { captionTrack } = setUp();
    captionTrack.load();
    await vi.waitFor(() => expect(captionTrack.cues).toHaveLength(1));
    expect(captionTrack.trackUrl).toBe('blob:test/0');
    captionTrack.clear();
    expect(captionTrack.cues).toEqual([]);
    expect(captionTrack.trackUrl).toBeUndefined();
    expect(revoke).toHaveBeenCalledWith('blob:test/0');
  });

  it.each([
    ['without a caption file', { captions: undefined }],
    ['of a video without speech', { noSpeech: true }]
  ])('requests nothing %s', (_, state) => {
    setUp(state).captionTrack.load();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('drops a file that arrives after the player has started another load', async () => {
    let answer!: (response: Response) => void;
    vi.mocked(fetch).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { input, captionTrack } = setUp();
    captionTrack.load();
    input.loadToken = 2;
    answer(new Response(VTT));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(captionTrack.cues).toEqual([]);
  });

  it('attaches the native track hidden and sets the mode only while it is attached', () => {
    const { captionTrack } = setUp();
    const element = trackElement();
    const detach = captionTrack.attach(element);
    expect(element.track.mode).toBe('hidden');
    captionTrack.setMode('showing');
    expect(element.track.mode).toBe('showing');
    detach();
    captionTrack.setMode('hidden');
    expect(element.track.mode).toBe('showing');
  });
});
