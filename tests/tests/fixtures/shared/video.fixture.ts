/**
 * @file video fixture (shared — voter + candidate).
 *
 * Shared function-fixture for the generic `Video` component (apps/frontend/src/lib/components/video/Video.svelte). Authored standalone under tests/tests/fixtures/shared/ (NOT extended into a voter- or candidate-scoped composition root) so BOTH apps can consume the same surface via a direct `createVideoReader(page)` import — mirroring the standalone `feedbackDialog.fixture.ts` / `langSelectorFixture.fixture.ts` shape.
 *
 * Surface:
 *  - video: Locator         — testid-bound `video` anchor (Video.svelte root <div>).
 *  - playButton, loopToggle, loop: Locator — the play control, the waiting-loop pause toggle and the waiting-loop `<video>`.
 *  - expectVideo(present)   — assert the Video element is shown in the viewport, or hidden.
 *  - serveVideoMedia(page)  — answer the dev-seed `/e2e-placeholder/**` media URLs from the generated files in `tests/tests/fixtures/media`.
 *
 * **Visibility-not-churn caveat (VERIFIED):** the Video root carries `class:hidden={!hasContent}` — it is hidden-not-destroyed (the element stays attached across page loads, toggled by the `hidden` class). So this reader asserts VISIBILITY, never mount/unmount:
 *  - `expectVideo(true)`  → `toBeVisible()` and `toBeInViewport()`. The voter Layout keeps the player's container collapsed (`max-height: 0`, `overflow: hidden`), transparent and `inert` until a question's `load()` settles; the player root is only clipped by that container, so `toBeVisible()` passes on a collapsed player too, while `toBeInViewport()` measures the clipped intersection and passes only once the player is open.
 *  - `expectVideo(false)` → `toBeHidden()` (the element stays attached —
 *    hidden, not detached; equivalent to `not.toBeVisible()` for a hidden-not-destroyed element, and the lint-preferred form)
 *
 * **Rigidity contract**:
 *  - NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 *  - All locators are testid-anchored via `testIds` (locale-resilient).
 *
 * Surface bound to:
 *  - apps/frontend/src/lib/components/video/Video.svelte root <div> (`data-testid="video"`, spread through `restProps` via `concatClass`).
 */

import { expect } from '@playwright/test';
import path from 'path';
import { testIds } from '../../utils/testIds';
import { TESTS_DIR } from '../../utils/testsDir';
import type { Locator, Page, Route } from '@playwright/test';

const MEDIA_DIR = path.join(TESTS_DIR, 'fixtures/media');

/** The stems of the generated clips in `tests/tests/fixtures/media`, each present as `.webm` (VP9) and `.mp4` (H.264). */
export type VideoClipStem = 'main-16x9' | 'loop-9x16' | 'main-0p8';

/** The clip served for each clip label the dev-seed templates use, before any override. */
const DEFAULT_CLIPS: Readonly<Record<string, VideoClipStem>> = {
  q1: 'main-16x9',
  q3: 'main-16x9',
  q5: 'main-0p8',
  'q1-loop': 'loop-9x16',
  'q3-loop': 'loop-9x16',
  'q5-loop': 'loop-9x16'
};

/** The question labels whose captions and poster are served. */
const CAPTIONED_LABELS: ReadonlySet<string> = new Set(['q1', 'q3', 'q5']);

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt',
  '.jpg': 'image/jpeg'
};

/** Options of {@link serveVideoMedia}. */
export interface ServeVideoMediaOptions {
  /** Serve another clip for a clip label, for both its `.webm` and `.mp4` source, e.g. `{ q1: 'main-0p8' }`. */
  overrides?: Readonly<Record<string, VideoClipStem>>;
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
 * A request's basename is looked up in a static table: `<label>.webm|.mp4` serves the clip for that label (`q1` and `q3` the 16:9 clip, `q5` the 0.8-ratio clip), `<label>-loop.webm|.mp4` the 9:16 loop, `<label>.vtt` the one-cue track and `<label>-poster.jpg` the poster. Anything else is answered with a 404; no file path is ever built from the URL.
 *
 * Both options are keyed on the clip label, which is the basename without its extension (`q1`, `q3-loop`, `q5`), so an override or a hold applies to every extension of that clip: to the WebM source Chromium plays and to the MP4 source a WebKit browser may pick instead.
 *
 * @param page - The page whose requests are answered.
 * @param options - Per-label clip overrides and the one label to hold.
 * @returns A handle whose `release()` lets a held clip through.
 */
export async function serveVideoMedia(page: Page, options: ServeVideoMediaOptions = {}): Promise<HeldVideoMedia> {
  const { overrides = {}, hold } = options;
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));

  await page.route('**/e2e-placeholder/**', async (route: Route) => {
    const basename = path.posix.basename(new URL(route.request().url()).pathname);
    const extension = path.posix.extname(basename);
    const label = basename.slice(0, basename.length - extension.length);
    const file = fixtureFileFor(label, extension, overrides);
    if (!file) return route.fulfill({ status: 404 });
    if (hold !== undefined && label === hold) await released;
    return route.fulfill({ path: path.join(MEDIA_DIR, file), contentType: CONTENT_TYPES[extension] });
  });

  return { release };
}

/**
 * The fixture file that answers a request for `<label><extension>`, or `undefined` when none does.
 */
function fixtureFileFor(
  label: string,
  extension: string,
  overrides: Readonly<Record<string, VideoClipStem>>
): string | undefined {
  if (extension === '.webm' || extension === '.mp4') {
    const stem = Object.hasOwn(overrides, label) ? overrides[label] : DEFAULT_CLIPS[label];
    return stem ? `${stem}${extension}` : undefined;
  }
  if (extension === '.vtt') return CAPTIONED_LABELS.has(label) ? 'one-cue.vtt' : undefined;
  if (extension === '.jpg' && label.endsWith('-poster')) {
    return CAPTIONED_LABELS.has(label.slice(0, -'-poster'.length)) ? 'poster.jpg' : undefined;
  }
  return undefined;
}

export interface VideoFixture {
  /** Locator for the generic Video component root (testid-anchored). */
  readonly video: Locator;
  /** Locator for the play control over the video (`VideoPlayButton`), shown when playback has not started or was refused. */
  readonly playButton: Locator;
  /** Locator for the control that pauses and resumes the waiting loop (`VideoLoopToggle`). */
  readonly loopToggle: Locator;
  /** Locator for the waiting-loop `<video>` element inside the Video component. */
  readonly loop: Locator;
  /**
   * Assertion: the Video element is shown in the viewport, not collapsed by its container (`present=true`), or hidden (`present=false`). Because the element is hidden-not-destroyed, this is a VISIBILITY assertion — NOT a mount/unmount churn check.
   */
  expectVideo(present: boolean): Promise<void>;
}

/**
 * Create a Video reader bound to `page`.
 *
 * The Video Locator is testid-anchored to `video`. The element is rendered
 * (attached) but toggles visibility via `class:hidden={!hasContent}`, so the reader asserts visibility rather than attachment/detachment.
 */
export function createVideoReader(page: Page): VideoFixture {
  const video = page.getByTestId(testIds.shared.video);

  return {
    video,
    playButton: page.getByTestId(testIds.shared.videoPlayButton),
    loopToggle: page.getByTestId(testIds.shared.videoLoopToggle),
    loop: page.getByTestId(testIds.shared.videoLoop),

    async expectVideo(present: boolean): Promise<void> {
      if (present) {
        await expect(video).toBeVisible();
        await expect(video).toBeInViewport();
      } else {
        // Hidden-not-destroyed: the element stays attached, toggled by the `hidden` class — `toBeHidden()` is the visible/hidden assertion (NOT a detachment check), equivalent to `not.toBeVisible()` here and the lint-preferred form (playwright/no-useless-not).
        await expect(video).toBeHidden();
      }
    }
  };
}
