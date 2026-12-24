/**
 * The `Video` player mounted for real against a fake component context whose `t` returns its key.
 *
 * Proves the public API that `VideoController`, the layout context and the banner's transcript toggle call (`load`, `togglePlay`, `toggleTranscript` and the `mode` binding) the accessible names and roles of the player's markup, its texts and their languages, and the analytics event. Playback, captions and sizing have test files of their own. Assertions are on the DOM, never on component state.
 */

import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { rejectWith } from '#lib/testing/media.ts';
import { videoSessionChoices } from './component-stores.svelte';
import {
  buttonNamed,
  captionsOf,
  CONTENT,
  cueTextsOf,
  DEFAULT_VTT,
  installVideoTestHooks,
  LOAD_DELAY,
  markMetadataLoaded,
  playButtonOf,
  render,
  renderLoaded,
  renderWithCaptions,
  settle,
  spyPlay,
  stubFetch,
  teardown,
  transcriptOf,
  videoOf
} from './video.testUtils';
import type * as ReporterModule from '#lib/clientErrors/reporter.ts';
import type { Player } from './video.testUtils';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

vi.mock('#lib/clientErrors/reporter.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ReporterModule>()),
  reportCaughtError: vi.fn()
}));

installVideoTestHooks();

/** Mark the analytics event of the current video as finished, by loading another video, and return its data. */
async function finishedEventOf(player: Player, onTrack: ReturnType<typeof vi.fn>): Promise<Record<string, unknown>> {
  const loaded = player.load({ ...CONTENT, title: 'Next' });
  await vi.advanceTimersByTimeAsync(LOAD_DELAY);
  await loaded;
  expect(onTrack).toHaveBeenCalledTimes(1);
  return onTrack.mock.calls[0][0].data;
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

  it('marks the track and the overlay with the caption file’s language, not the UI locale', async () => {
    const fetches = stubFetch(() => Promise.resolve(new Response(DEFAULT_VTT)));
    const { root } = await renderWithCaptions({ ...CONTENT, captions: { src: '/x.vtt', lang: 'fi' } });
    expect(fetches.map(({ url }) => url)).toEqual(['/x.vtt']);
    expect(root.querySelector('track')!.getAttribute('srclang')).toBe('fi');
    expect(captionsOf(root)!.getAttribute('lang')).toBe('fi');
  });

  it('load() called from an effect, as the question pages call it, does not make that effect run again', () => {
    vi.useFakeTimers();
    const { player } = render();
    let runs = 0;
    const stop = $effect.root(() => {
      $effect(() => {
        runs++;
        player.load({ ...CONTENT });
      });
    });
    teardown.push(stop);
    flushSync();
    flushSync();
    expect(runs).toBe(1);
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

  it('applies showCaptions given to load() when the voter has not chosen', async () => {
    const { root } = await renderWithCaptions({ ...CONTENT, showCaptions: false });
    expect(captionsOf(root)).toBeNull();
  });

  it('keeps the voter’s caption choice over showCaptions given to load()', async () => {
    videoSessionChoices.set({ muted: false, captionsHidden: false, transcriptVisible: undefined });
    const { root } = await renderWithCaptions({ ...CONTENT, showCaptions: false });
    expect(cueTextsOf(root)).toEqual(['Default caption']);
  });

  it('opens the transcript when load() is given showTranscript and the voter has not chosen', async () => {
    vi.useFakeTimers();
    const { player, root, bound } = render();
    const loaded = player.load({ ...CONTENT, showTranscript: true, transcript: '<p>Hello</p>' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(false);
    expect(bound.mode).toBe('text');
  });

  it('keeps the voter’s transcript choice over showTranscript given to load()', async () => {
    videoSessionChoices.set({ muted: false, captionsHidden: undefined, transcriptVisible: false });
    vi.useFakeTimers();
    const { player, root, bound } = render();
    const loaded = player.load({ ...CONTENT, showTranscript: true, transcript: '<p>Hello</p>' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(true);
    expect(bound.mode).toBe('video');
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

  it('labels the seek slider as video progress, with no NaN or infinite maximum', () => {
    const { root } = render({ ...CONTENT });
    videoOf(root).dispatchEvent(new Event('durationchange'));
    flushSync();
    const slider = root.querySelector<HTMLInputElement>('[data-testid="video-seek"]')!;
    expect(slider.getAttribute('aria-label')).toBe('components.video.progressLabel');
    expect(Number.isFinite(Number(slider.max))).toBe(true);
    expect(root.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('names the caption toggle by the action it performs', () => {
    const { root } = render({ ...CONTENT });
    const toggle = buttonNamed(root, 'components.video.hideCaptions', 'components.video.showCaptions')!;
    expect(toggle.getAttribute('aria-label')).toBe('components.video.hideCaptions');
    toggle.click();
    flushSync();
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

describe('Video — the languages of its texts', () => {
  const TEXTS = {
    title: 'Muodot',
    titleLang: 'fi',
    description: 'Kuvaus',
    descriptionLang: 'sv',
    transcript: '<p>Litterointi</p>',
    transcriptLang: 'da'
  };
  const NO_SPEECH = { ...CONTENT, captions: undefined, noSpeech: true, ...TEXTS };

  /** The `lang` the title, the authored transcript and the visually hidden description are marked with. */
  function langsOf(root: HTMLElement): Array<string | null | undefined> {
    return [
      videoOf(root).getAttribute('lang'),
      transcriptOf(root).querySelector('p')?.closest('[lang]')?.getAttribute('lang'),
      root.querySelector('[data-testid="video-description"]')?.getAttribute('lang')
    ];
  }

  it('marks the title, the transcript and the description, and replaces the languages on load()', async () => {
    vi.useFakeTimers();
    const { player, root } = render(NO_SPEECH);
    expect(langsOf(root)).toEqual(['fi', 'da', 'sv']);
    async function load(content: Record<string, unknown>): Promise<void> {
      const loaded = player.load(content);
      await vi.advanceTimersByTimeAsync(LOAD_DELAY);
      await loaded;
      flushSync();
    }
    await load({ ...NO_SPEECH, titleLang: 'en', transcriptLang: 'et', descriptionLang: 'fr' });
    expect(langsOf(root)).toEqual(['en', 'et', 'fr']);
    await load({ ...NO_SPEECH, titleLang: undefined, transcriptLang: undefined, descriptionLang: undefined });
    expect(langsOf(root)).toEqual([null, undefined, null]);
  });

  it('marks the description shown in place of a transcript', async () => {
    vi.useFakeTimers();
    const { player, root } = render({ ...NO_SPEECH, transcript: undefined, showTranscript: true });
    expect(transcriptOf(root).querySelector('p')!.getAttribute('lang')).toBe('sv');
    const loaded = player.load({ ...NO_SPEECH, transcript: undefined, descriptionLang: 'fr' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(transcriptOf(root).querySelector('p')!.getAttribute('lang')).toBe('fr');
  });
});

describe('Video — a noSpeech video', () => {
  const NO_SPEECH = {
    title: 'Shapes',
    sources: ['/s.webm'],
    poster: '/s.jpg',
    noSpeech: true,
    description: 'Kuvaus'
  };

  /** Load content into an empty player, let the load settle and return the player and its root. */
  async function loadSettled(content: Record<string, unknown>): Promise<{ player: Player; root: HTMLElement }> {
    vi.useFakeTimers();
    const { player, root } = render();
    const result = player.load(content);
    vi.advanceTimersByTime(LOAD_DELAY);
    await expect(result).resolves.toBe(true);
    flushSync();
    return { player, root };
  }

  it('shows the player without captions: no caption button, no track, and the description describes the video', async () => {
    const { root } = await loadSettled({ ...NO_SPEECH });
    expect(root.classList.contains('hidden')).toBe(false);
    expect(buttonNamed(root, 'components.video.showCaptions', 'components.video.hideCaptions')).toBeUndefined();
    expect(root.querySelector('track')).toBeNull();
    const describedBy = videoOf(root).getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const description = document.getElementById(describedBy!);
    expect(description?.textContent?.trim()).toBe('Kuvaus');
    expect(root.contains(description)).toBe(true);
  });

  it('shows the description in the transcript when no transcript is given', async () => {
    const { player, root } = await loadSettled({ ...NO_SPEECH });
    player.toggleTranscript(true);
    flushSync();
    const region = transcriptOf(root);
    expect(region.classList.contains('hidden')).toBe(false);
    expect(region.textContent?.trim()).toBe('Kuvaus');
  });

  it('renders the description as text, never as HTML', async () => {
    const { player, root } = await loadSettled({ ...NO_SPEECH, description: '<b onclick="x()">Kuvaus</b>' });
    player.toggleTranscript(true);
    flushSync();
    const region = transcriptOf(root);
    expect(region.textContent).toContain('<b onclick="x()">Kuvaus</b>');
    expect(region.querySelector('b')).toBeNull();
  });

  it('shows the authored transcript instead of the description when one is given', async () => {
    const { player, root } = await loadSettled({ ...NO_SPEECH, transcript: '<p>Litterointi</p>' });
    player.toggleTranscript(true);
    flushSync();
    const region = transcriptOf(root);
    expect(region.classList.contains('hidden')).toBe(false);
    expect(region.querySelector('p')?.textContent).toBe('Litterointi');
    expect(region.textContent).not.toContain('Kuvaus');
  });

  it('has no axe violations', async () => {
    const { root } = await loadSettled({ ...NO_SPEECH });
    markMetadataLoaded(videoOf(root));
    vi.useRealTimers();
    await expectNoAxeViolations(root.parentElement!);
  });
});

describe('Video — the analytics event', () => {
  it.each([
    ['a pressed start', () => Promise.resolve(), false],
    [
      'a pressed start the browser allows only muted',
      (index: number) => (index === 0 ? rejectWith('NotAllowedError')() : Promise.resolve()),
      true
    ]
  ])('records in startMuted whether %s was muted', async (_, answer, startMuted) => {
    const onTrack = vi.fn();
    spyPlay(answer);
    const { player, root } = await renderLoaded(CONTENT, { startMode: 'click', onTrack });
    playButtonOf(root)!.click();
    await settle();
    expect(await finishedEventOf(player, onTrack)).toMatchObject({ startMuted, started: true });
  });

  it('is sent without `started` for a video shown and never started', async () => {
    const onTrack = vi.fn();
    spyPlay();
    const { player } = await renderLoaded(CONTENT, { startMode: 'click', onTrack });
    const data = await finishedEventOf(player, onTrack);
    expect(data).toMatchObject({ endAt: 0 });
    expect(data).not.toHaveProperty('started');
  });

  it('records the skips of a video without captions', async () => {
    const onTrack = vi.fn();
    spyPlay();
    const { player } = await renderLoaded({ ...CONTENT, captions: undefined, noSpeech: true }, { onTrack });
    player.jump(1);
    player.jump(-1);
    expect(await finishedEventOf(player, onTrack)).toMatchObject({ jump: '1,-1,' });
  });

  it('records a move of the seek slider', async () => {
    const onTrack = vi.fn();
    spyPlay();
    const { player, root } = await renderLoaded(CONTENT, { onTrack });
    root
      .querySelector('[data-testid="video-seek"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    const data = await finishedEventOf(player, onTrack);
    expect(data).toMatchObject({ seeked: true });
    expect(data).not.toHaveProperty('fullscreen');
  });

  it.each([
    [
      'the player box',
      (root: HTMLElement) => {
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => root });
        teardown.push(() => Reflect.deleteProperty(document, 'fullscreenElement'));
        document.dispatchEvent(new Event('fullscreenchange'));
      }
    ],
    ['the native player', (root: HTMLElement) => videoOf(root).dispatchEvent(new Event('webkitbeginfullscreen'))]
  ])('records fullscreen of %s', async (_, enter) => {
    const onTrack = vi.fn();
    spyPlay();
    const { player, root } = await renderLoaded(CONTENT, { onTrack });
    enter(root);
    expect(await finishedEventOf(player, onTrack)).toMatchObject({ fullscreen: true });
  });
});
