import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VideoTracking } from './useVideoTracking.svelte';
import type { Mock } from 'vitest';
import type { TrackingEvent } from '#lib/contexts/app/tracking/index.ts';
import type { VideoTrackingSnapshot } from './useVideoTracking.svelte';

type Emit = (event: TrackingEvent<'video'>) => void;

describe('VideoTracking', () => {
  let snapshot: VideoTrackingSnapshot;
  let emit: Mock<Emit>;
  let tracking: VideoTracking;

  beforeEach(() => {
    snapshot = {
      hasContent: true,
      src: 'https://example.org/video.mp4',
      currentTime: 0,
      duration: 20,
      atEnd: false,
      muted: true,
      transcriptVisible: false,
      captionsShown: true
    };
    emit = vi.fn<Emit>();
    tracking = new VideoTracking(
      () => snapshot,
      () => emit
    );
  });

  it('emits one event with the start fields read at start and the end fields read at end', () => {
    tracking.start();
    snapshot = { ...snapshot, currentTime: 5, muted: false, transcriptVisible: true, captionsShown: false };
    tracking.end();
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith({
      name: 'video',
      data: {
        startMuted: true,
        startWithTranscript: false,
        startWithCaptions: true,
        src: 'https://example.org/video.mp4',
        duration: 20,
        endAt: 0.25,
        endMuted: false,
        endWithTranscript: true,
        endWithCaptions: false
      }
    });
  });

  it.each<[string, boolean, boolean]>([
    ['captions shown at start, hidden at end', true, false],
    ['captions hidden at start, shown at end', false, true]
  ])('records whether captions were shown: %s', (_label, atStart, atEnd) => {
    snapshot.captionsShown = atStart;
    tracking.start();
    snapshot.captionsShown = atEnd;
    tracking.end();
    const { data } = emit.mock.calls[0][0];
    expect(data.startWithCaptions).toBe(atStart);
    expect(data.endWithCaptions).toBe(atEnd);
  });

  it('strips the query string and fragment from the source', () => {
    snapshot.src = 'https://example.org/video.mp4?token=secret#t=10';
    tracking.start();
    tracking.end();
    expect(emit.mock.calls[0][0].data.src).toBe('https://example.org/video.mp4');
  });

  it.each<[string, number, number, boolean, number | 'end' | undefined, number | undefined]>([
    ['at the end', 19.98, 20, true, 'end', 20],
    ['part way', 5, 20, false, 0.25, 20],
    ['a zero duration', 0, 0, false, 0, 0],
    ['an infinite duration', 5, Infinity, false, undefined, undefined],
    ['a NaN duration', 0, NaN, false, undefined, undefined]
  ])('end point and duration for %s', (_label, currentTime, duration, atEnd, endAt, expectedDuration) => {
    snapshot = { ...snapshot, currentTime, duration, atEnd };
    tracking.start();
    tracking.end();
    const { data } = emit.mock.calls[0][0];
    expect(data.endAt).toBe(endAt);
    expect(data.duration).toBe(expectedDuration);
  });

  it('emits nothing on a second end', () => {
    tracking.start();
    tracking.end();
    tracking.end();
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('emits nothing when no event was started', () => {
    tracking.end();
    expect(emit).not.toHaveBeenCalled();
  });

  it('does not start an event without content', () => {
    snapshot.hasContent = false;
    tracking.start();
    tracking.add({ error: true });
    tracking.end();
    expect(emit).not.toHaveBeenCalled();
  });

  it('keeps the start fields of an event already started', () => {
    tracking.start();
    snapshot.muted = false;
    tracking.start();
    tracking.end();
    expect(emit.mock.calls[0][0].data.startMuted).toBe(true);
  });

  it('merges added data into the open event', () => {
    tracking.start();
    tracking.add({ error: true });
    tracking.add({ ended: true });
    tracking.end();
    expect(emit.mock.calls[0][0].data).toMatchObject({ startMuted: true, error: true, ended: true });
  });

  it('merges the result of an updater into the open event, keeping the other fields', () => {
    tracking.start();
    tracking.add((data) => ({ jump: `${data.jump ?? ''}1,` }));
    tracking.add((data) => ({ jump: `${data.jump ?? ''}-1,` }));
    tracking.end();
    expect(emit.mock.calls[0][0].data).toMatchObject({ startMuted: true, startWithCaptions: true, jump: '1,-1,' });
  });

  it('starts an event when data is added with none open', () => {
    tracking.add({ error: true });
    tracking.end();
    expect(emit.mock.calls[0][0].data).toMatchObject({ startMuted: true, error: true });
  });

  it('reads the emitter when the event ends', () => {
    const later = vi.fn<Emit>();
    let current: Emit | undefined = undefined;
    tracking = new VideoTracking(
      () => snapshot,
      () => current
    );
    tracking.start();
    current = later;
    tracking.end();
    expect(later).toHaveBeenCalledTimes(1);
  });
});
