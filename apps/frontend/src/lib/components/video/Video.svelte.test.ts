/**
 * The `Video` player mounted for real against a fake component context whose `t` returns its key.
 *
 * Proves the public API that `VideoController`, the layout context and the banner's transcript toggle call (`load`, `togglePlay`, `toggleTranscript` and the `mode` binding) and the accessible names and roles of the player's markup. Assertions are on the DOM, never on component state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMediaPlayback } from '#lib/testing/media.ts';
import { videoPreferences } from './component-stores.svelte';
import type { VideoMode } from './Video.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

const { Video } = await import('.');

const CONTENT = {
  title: 'Introduction',
  sources: ['/a.webm'],
  captions: '/a.vtt',
  poster: '/p.jpg',
  aspectRatio: 16 / 9
};

/** The delay `load` waits before it reloads the media, with a margin. */
const LOAD_DELAY = 300;

let restoreMedia: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreMedia = stubMediaPlayback();
});

afterAll(() => restoreMedia());

beforeEach(() => {
  videoPreferences.set({ muted: false, textTracksHidden: undefined, transcriptVisible: undefined });
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The exported functions of the player that the tests call. */
type Player = {
  load: (props: Record<string, unknown>) => Promise<boolean>;
  togglePlay: (action?: 'play' | 'pause' | 'replay') => void;
  toggleTranscript: (show?: boolean) => void;
};

/** Mount a player with the given props and return it, its root and a record of the bound `mode`. */
function render(props: Record<string, unknown> = {}): {
  player: Player;
  root: HTMLElement;
  target: HTMLElement;
  bound: { mode: VideoMode | undefined };
} {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const bound: { mode: VideoMode | undefined } = { mode: undefined };
  const allProps = {
    ...props,
    get mode() {
      return bound.mode;
    },
    set mode(value: VideoMode | undefined) {
      bound.mode = value;
    }
  };
  const player = mount(Video as never, { target, props: allProps as never }) as Player;
  flushSync();
  teardown.push(() => {
    unmount(player);
    target.remove();
  });
  return { player, root: target.querySelector<HTMLElement>('[data-testid="video"]')!, target, bound };
}

/** The `<video>` element of a mounted player. */
function videoOf(root: HTMLElement): HTMLVideoElement {
  return root.querySelector('video')!;
}

/** The transcript region of a mounted player. */
function transcriptOf(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>('.video-transcript')!;
}

/** The icon button whose accessible name is one of the given keys. */
function buttonNamed(root: HTMLElement, ...names: Array<string>): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')].find((b) => names.includes(b.getAttribute('aria-label') ?? ''));
}

/**
 * Mark a video's metadata as loaded, as a browser does before the user can see it. axe waits for the metadata of an autoplaying video, which jsdom never loads.
 */
function markMetadataLoaded(video: HTMLVideoElement): void {
  Object.defineProperty(video, 'readyState', { configurable: true, get: () => HTMLMediaElement.HAVE_METADATA });
}

/** Give a video element one text track, which jsdom does not implement. */
function stubTextTrack(video: HTMLVideoElement, mode: TextTrackMode): { mode: TextTrackMode } {
  const track = { mode, cues: null };
  Object.defineProperty(video, 'textTracks', { configurable: true, get: () => [track] });
  return track;
}

describe('Video — the public API', () => {
  it('renders the root hidden, not destroyed, without content', () => {
    const { root } = render();
    expect(root).not.toBeNull();
    expect(root.classList.contains('hidden')).toBe(true);
    expect(videoOf(root)).not.toBeNull();
  });

  it('loads content: resolves true, shows the root and renders one source per URL', async () => {
    vi.useFakeTimers();
    const { player, root } = render();
    const result = player.load({ ...CONTENT });
    vi.advanceTimersByTime(LOAD_DELAY);
    await expect(result).resolves.toBe(true);
    flushSync();
    expect(root.classList.contains('hidden')).toBe(false);
    const sources = root.querySelectorAll('source');
    expect(sources).toHaveLength(1);
    expect(sources[0].getAttribute('src')).toBe('/a.webm');
    expect(sources[0].getAttribute('type')).toBe('video/webm');
  });

  it('pauses the media with togglePlay("pause")', () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    const { player } = render({ ...CONTENT });
    player.togglePlay('pause');
    expect(pause).toHaveBeenCalled();
  });

  it('toggles the transcript and writes the bound mode', () => {
    const { player, root, bound } = render({ ...CONTENT });
    expect(bound.mode).toBe('video');
    expect(transcriptOf(root).classList.contains('hidden')).toBe(true);
    player.toggleTranscript();
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(false);
    expect(bound.mode).toBe('text');
    player.toggleTranscript();
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(true);
    expect(bound.mode).toBe('video');
  });

  it('renders the track without `default` when captions are off at mount', () => {
    const { root } = render({ ...CONTENT, showCaptions: false });
    expect(root.querySelector('track')!.hasAttribute('default')).toBe(false);
  });

  it('renders the track as `default` when captions are on at mount', () => {
    const { root } = render({ ...CONTENT });
    expect(root.querySelector('track')!.hasAttribute('default')).toBe(true);
  });
});

describe('Video — accessible names and roles', () => {
  it('makes the transcript a focusable, named region', () => {
    const { root } = render({ ...CONTENT, showTranscript: true });
    const region = transcriptOf(root);
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.getAttribute('aria-label')).toBeTruthy();
  });

  it('names the video by its title, with no title tooltip', () => {
    const { root } = render({ ...CONTENT });
    const video = videoOf(root);
    expect(video.getAttribute('aria-label')).toBe(CONTENT.title);
    expect(video.hasAttribute('title')).toBe(false);
  });

  it('labels the progress bar as video progress, with no NaN or infinite maximum', () => {
    const { root } = render({ ...CONTENT });
    videoOf(root).dispatchEvent(new Event('durationchange'));
    flushSync();
    const bar = root.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-label')).toBe('components.video.progressLabel');
    const max = bar.getAttribute('aria-valuemax');
    if (max != null) expect(Number.isFinite(Number(max))).toBe(true);
  });

  it('names the caption toggle by the action it performs', () => {
    const { root } = render({ ...CONTENT });
    const track = stubTextTrack(videoOf(root), 'showing');
    const toggle = buttonNamed(root, 'components.video.hideCaptions', 'components.video.showCaptions')!;
    expect(toggle.getAttribute('aria-label')).toBe('components.video.hideCaptions');
    toggle.click();
    flushSync();
    expect(track.mode).toBe('hidden');
    expect(toggle.getAttribute('aria-label')).toBe('components.video.showCaptions');
  });

  it('names the middle tap zone by the play button’s action', () => {
    const { root } = render({ ...CONTENT });
    const zones = root.querySelectorAll('button[aria-hidden="true"]');
    expect(zones).toHaveLength(3);
    expect(zones[1].textContent?.trim()).toBe('components.video.play');
  });

  it('has no axe violations in video mode', async () => {
    const { target, root } = render({ ...CONTENT });
    markMetadataLoaded(videoOf(root));
    await expectNoAxeViolations(target);
  });

  it('has no axe violations in transcript mode', async () => {
    const { target, root } = render({ ...CONTENT, showTranscript: true, transcript: '<p>Hello</p>' });
    markMetadataLoaded(videoOf(root));
    await expectNoAxeViolations(target);
  });
});

describe('Video — the transcript', () => {
  it('renders no event handler attribute from the transcript HTML', () => {
    const { root } = render({
      ...CONTENT,
      showTranscript: true,
      transcript: '<p>Hi</p><img src=x onerror=alert(1)>'
    });
    const region = transcriptOf(root);
    expect(region.textContent).toContain('Hi');
    expect(region.querySelector('[onerror]')).toBeNull();
  });
});
