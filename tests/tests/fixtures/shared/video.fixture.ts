/**
 * @file video fixture (shared — voter + candidate).
 *
 * Shared function-fixture for the generic `Video` component (apps/frontend/src/lib/components/video/Video.svelte). Authored standalone under tests/tests/fixtures/shared/ (NOT extended into a voter- or candidate-scoped composition root) so BOTH apps can consume the same surface via a direct `createVideoReader(page)` import — mirroring the standalone `feedbackDialog.fixture.ts` / `langSelectorFixture.fixture.ts` shape.
 *
 * Surface:
 *  - video: Locator         — testid-bound `video` anchor (Video.svelte root <div>).
 *  - container: Locator     — testid-bound `video-container` anchor (the main Layout's `@container` wrapper around the player).
 *  - playButton, loopToggle, loop: Locator — the play control, the waiting-loop pause toggle and the waiting-loop `<video>`.
 *  - expectVideo(present)   — assert the Video element is shown in the viewport, or hidden.
 *  - mainVideoOf(page)      — the main `<video>` of the player, not its waiting loop.
 *  - servedVideoFiles()     — every served name with its fixture file, which `tests/scripts/device-walk-media.ts` copies for a real device.
 *  - serveVideoMedia(page)  — answer the dev-seed `/e2e-placeholder/**` media URLs from the generated files in `tests/tests/fixtures/media`.
 *
 * **Visibility, not churn:** the Video stays attached across questions, so this reader asserts VISIBILITY, never mount/unmount. The main Layout, shared by the voter and contestant apps, hides the player by collapsing its `@container` wrapper (`max-height: 0`, `overflow: hidden`), making the player transparent and the wrapper `inert`. The Video root's own `hidden` class applies only before the first `load()`; after that a hidden player keeps its box, which is only clipped by the collapsed wrapper.
 *  - `expectVideo(true)`  → the Video root is `toBeVisible()` and `toBeInViewport()`, and the wrapper is not `inert`. `toBeVisible()` passes on a clipped player too; `toBeInViewport()` measures the clipped intersection and passes only once the wrapper is open.
 *  - `expectVideo(false)` → the wrapper is `toBeHidden()` (its height is 0) and `inert`. The Video root is not asserted: a player with an aspect-ratio or fitted height keeps a non-zero box inside the collapsed wrapper and reads as visible.
 *
 * **Rigidity contract**:
 *  - NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 *  - All locators are testid-anchored via `testIds` (locale-resilient).
 *
 * Surface bound to:
 *  - apps/frontend/src/lib/components/video/Video.svelte root <div> (`data-testid="video"`, spread through `restProps` via `concatClass`).
 *  - apps/frontend/src/lib/layouts/main/Layout.svelte `@container` wrapper (`data-testid="video-container"`).
 */

import { expect } from '@playwright/test';
import { readFile } from 'fs/promises';
import path from 'path';
import { testIds } from '../../utils/testIds';
import { TESTS_DIR } from '../../utils/testsDir';
import type { Locator, Page, Route } from '@playwright/test';

/** The folder of the generated media files. */
export const MEDIA_DIR = path.join(TESTS_DIR, 'fixtures/media');

/** The stems of the generated clips in `tests/tests/fixtures/media`, each present as `.webm` (VP9) and `.mp4` (H.264). */
export type VideoClipStem = 'main-16x9' | 'main-16x9-8s' | 'loop-9x16' | 'main-0p8';

/** The caption fixture files in `tests/tests/fixtures/media` that a caption override may serve. */
export type CaptionFixture = 'one-cue.vtt' | 'eight-cues.vtt' | 'q1-en.vtt' | 'q1-fi.srt';

/** The clip served for each clip label the dev-seed templates use, before any override. */
const DEFAULT_CLIPS: Readonly<Record<string, VideoClipStem>> = {
  q1: 'main-16x9',
  q3: 'main-16x9',
  q5: 'main-0p8',
  'q1-loop': 'loop-9x16',
  'q3-loop': 'loop-9x16',
  'q5-loop': 'loop-9x16'
};

/** The question labels whose `<label>.vtt` one-cue track and poster are served. */
const CAPTIONED_LABELS: ReadonlySet<string> = new Set(['q1', 'q3', 'q5']);

/** The per-locale caption files, each served by its own basename. */
const LOCALE_CAPTION_FILES: ReadonlySet<string> = new Set(['q1-en.vtt', 'q1-fi.srt']);

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt',
  '.srt': 'application/x-subrip',
  '.jpg': 'image/jpeg'
};

/** Options of {@link serveVideoMedia}. */
export interface ServeVideoMediaOptions {
  /** Serve another clip for a clip label, for both its `.webm` and `.mp4` source, e.g. `{ q1: 'main-0p8' }`. */
  overrides?: Readonly<Record<string, VideoClipStem>>;
  /** Serve another caption file for a requested caption basename, e.g. `{ 'q1-en.vtt': 'eight-cues.vtt' }`. */
  captionOverrides?: Readonly<Record<string, CaptionFixture>>;
  /** A clip label whose responses, for every extension, wait until {@link HeldVideoMedia.release} is called. */
  hold?: string;
}

/** The handle {@link serveVideoMedia} returns. */
export interface HeldVideoMedia {
  /** Let the held responses through. Does nothing when nothing is held, or when called again. */
  release(): void;
}

/**
 * Answer every request the page makes for `/e2e-placeholder/**` from the generated files in `tests/tests/fixtures/media`, so the dev-seed video carriers load real, decodable media.
 *
 * A request's basename is looked up in a static table: `<label>.webm|.mp4` serves the clip for that label (`q1` and `q3` the 16:9 clip, `q5` the 0.8-ratio clip), `<label>-loop.webm|.mp4` the 9:16 loop, `<label>.vtt` the one-cue track, `q1-en.vtt` and `q1-fi.srt` q1's English and Finnish caption files, and `<label>-poster.jpg` the poster. Anything else is answered with a 404; no file path is ever built from the URL.
 *
 * A caption override is keyed on the requested caption basename (`q1-en.vtt`) and names the fixture file that answers it instead.
 *
 * A clip is served as a server that supports byte ranges serves it: with `Accept-Ranges: bytes`, and a request with a `Range` header gets a 206 with that slice. A browser makes a media resource seekable only when its server answers ranges; without them every seek lands at 0.
 *
 * The clip override and the hold are keyed on the clip label, which is the basename without its extension (`q1`, `q3-loop`, `q5`), so an override or a hold applies to every extension of that clip: to the WebM source Chromium plays and to the MP4 source a WebKit browser may pick instead.
 *
 * @param page - The page whose requests are answered.
 * @param options - Per-label clip overrides, per-basename caption overrides and the one label to hold.
 * @returns A handle whose `release()` lets a held clip through.
 */
export async function serveVideoMedia(page: Page, options: ServeVideoMediaOptions = {}): Promise<HeldVideoMedia> {
  const { overrides = {}, captionOverrides = {}, hold } = options;
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));

  await page.route('**/e2e-placeholder/**', async (route: Route) => {
    const basename = path.posix.basename(new URL(route.request().url()).pathname);
    const extension = path.posix.extname(basename);
    const label = basename.slice(0, basename.length - extension.length);
    const file = Object.hasOwn(captionOverrides, basename)
      ? captionOverrides[basename]
      : fixtureFileFor(basename, overrides);
    if (!file) return route.fulfill({ status: 404 });
    if (hold !== undefined && label === hold) await released;
    if (extension === '.webm' || extension === '.mp4') return fulfillRanged(route, file, CONTENT_TYPES[extension]);
    return route.fulfill({ path: path.join(MEDIA_DIR, file), contentType: CONTENT_TYPES[extension] });
  });

  return { release };
}

/**
 * Answer a media request from a fixture file as a server with byte-range support does: the whole file with `Accept-Ranges: bytes`, or, for a `Range: bytes=<start>-<end>` or `bytes=-<suffix>` request, a 206 with that slice and its `Content-Range`. A range that does not fit the file gets a 416.
 */
async function fulfillRanged(route: Route, file: string, contentType: string): Promise<void> {
  const body = await readFile(path.join(MEDIA_DIR, file));
  const size = body.length;
  const range = /^bytes=(\d*)-(\d*)$/.exec(route.request().headers()['range'] ?? '');
  if (!range || (range[1] === '' && range[2] === '')) {
    return route.fulfill({ status: 200, body, headers: { 'content-type': contentType, 'accept-ranges': 'bytes' } });
  }
  const start = range[1] === '' ? Math.max(0, size - Number(range[2])) : Number(range[1]);
  const end = range[1] === '' || range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
  if (start > end || start >= size) {
    return route.fulfill({ status: 416, headers: { 'content-range': `bytes */${size}` } });
  }
  return route.fulfill({
    status: 206,
    body: body.subarray(start, end + 1),
    headers: {
      'content-type': contentType,
      'accept-ranges': 'bytes',
      'content-range': `bytes ${start}-${end}/${size}`
    }
  });
}

/**
 * Every name {@link serveVideoMedia} serves under `/e2e-placeholder/`, with the fixture file in {@link MEDIA_DIR} that answers it.
 *
 * @param overrides - Another clip for a clip label, for both its `.webm` and `.mp4` name.
 */
export function servedVideoFiles(overrides: Readonly<Record<string, VideoClipStem>> = {}): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [label, stem] of Object.entries({ ...DEFAULT_CLIPS, ...overrides })) {
    for (const extension of ['.webm', '.mp4']) files[`${label}${extension}`] = `${stem}${extension}`;
  }
  for (const label of CAPTIONED_LABELS) {
    files[`${label}.vtt`] = 'one-cue.vtt';
    files[`${label}-poster.jpg`] = 'poster.jpg';
  }
  for (const name of LOCALE_CAPTION_FILES) files[name] = name;
  return files;
}

/**
 * The fixture file that answers a request for `basename`, or `undefined` when none does.
 */
function fixtureFileFor(basename: string, overrides: Readonly<Record<string, VideoClipStem>>): string | undefined {
  const files = servedVideoFiles(overrides);
  return Object.hasOwn(files, basename) ? files[basename] : undefined;
}

export interface VideoFixture {
  /** Locator for the generic Video component root (testid-anchored). */
  readonly video: Locator;
  /** Locator for the main Layout's `@container` wrapper, which collapses and turns `inert` to hide the player. */
  readonly container: Locator;
  /** Locator for the play control over the video (`VideoPlayButton`), shown when playback has not started or was refused. */
  readonly playButton: Locator;
  /** Locator for the control that pauses and resumes the waiting loop (`VideoLoopToggle`). */
  readonly loopToggle: Locator;
  /** Locator for the waiting-loop `<video>` element inside the Video component. */
  readonly loop: Locator;
  /**
   * Assertion: the Video element is shown in the viewport inside an open, interactive container (`present=true`), or its container is collapsed and `inert` (`present=false`). The element stays attached, so this is a VISIBILITY assertion — NOT a mount/unmount churn check.
   */
  expectVideo(present: boolean): Promise<void>;
}

/** The main `<video>` of the player: the element that is not the waiting loop. */
export function mainVideoOf(page: Page): Locator {
  // reason: the main <video> has no role and no testid of its own; a tag sub-locator scoped to the testid'd Video root is locale-stable, and excluding the loop's testid leaves the main element.
  // eslint-disable-next-line playwright/no-restricted-locators
  return page.getByTestId(testIds.shared.video).locator(`video:not([data-testid="${testIds.shared.videoLoop}"])`);
}

/**
 * Create a Video reader bound to `page`.
 *
 * The Video Locator is testid-anchored to `video` and its container to `video-container`. The element stays attached and is hidden by its collapsed, `inert` container, so the reader asserts visibility rather than attachment/detachment.
 */
export function createVideoReader(page: Page): VideoFixture {
  const video = page.getByTestId(testIds.shared.video);
  const container = page.getByTestId(testIds.shared.videoContainer);

  return {
    video,
    container,
    playButton: page.getByTestId(testIds.shared.videoPlayButton),
    loopToggle: page.getByTestId(testIds.shared.videoLoopToggle),
    loop: page.getByTestId(testIds.shared.videoLoop),

    async expectVideo(present: boolean): Promise<void> {
      if (present) {
        await expect(video).toBeVisible();
        await expect(video).toBeInViewport();
        await expect(container).toHaveJSProperty('inert', false);
      } else {
        // The collapsed container has no height, so it reads as hidden; the player inside it may keep its own box.
        await expect(container).toBeHidden();
        await expect(container).toHaveJSProperty('inert', true);
      }
    }
  };
}
