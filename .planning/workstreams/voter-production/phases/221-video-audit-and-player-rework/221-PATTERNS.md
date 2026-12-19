# Phase 221: Video Audit and Player Rework - Pattern Map

**Mapped:** 2026-12-13
**Files analyzed:** 38 (new and modified, including docs, catalogs and test infrastructure)
**Analogs found:** 35 / 38

All paths below are repo-relative to `/home/user/voting-advice-application`. Frontend paths drop the `apps/frontend/src/` prefix where it says `lib/...`.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `.planning/.../221-AUDIT.md` (new) | planning doc | n/a | RESEARCH.md § Audit Seed Findings (A1–A30 table) | seed exists |
| spike: `lib/components/video/VideojsVideo.svelte` (throwaway branch, D-16) | component | event-driven | `lib/components/video/Video.svelte` (API surface it must reproduce) | role-match |
| `lib/components/video/videoPlayback.ts` (new) | utility (pure reducer) | transform | `lib/utils/viewTransition.ts` (pure gates incl. reduced motion) | role-match |
| `lib/components/video/videoPlayback.test.ts` (new) | test | table | `lib/utils/viewTransition.test.ts` (array-of-arrays `it.each`) | exact |
| `lib/components/video/videoSizing.ts` (new) | utility (pure) | transform | `lib/layouts/main/Header.svelte:50-70` static `BACKGROUND_CLASS` lookup | partial |
| `lib/components/video/videoSizing.test.ts` (new) | test | table | `lib/utils/viewTransition.test.ts` | exact |
| `lib/components/video/videoCues.ts` (new, extracted) | utility | transform | `Video.svelte:584-640` (`getTrack`, `buildTranscript`, `findCue`) | exact (move) |
| `lib/components/video/videoCues.test.ts` (new) | test | table | `lib/utils/viewTransition.test.ts` | role-match |
| `lib/components/video/useVideoTracking.svelte.ts` (new, extracted) | hook (runes class) | event-driven | `Video.svelte:322-387` + `lib/utils/wallClock.svelte.ts` (class shape) | exact (move) |
| `lib/components/video/useVideoErrorWatchdog.svelte.ts` (new, extracted) | hook (runes class) | polling | `Video.svelte:185-278` + `lib/utils/wallClock.svelte.ts` (interval lifecycle) | exact (move) |
| `lib/components/video/VideoControls.svelte` + `.type.ts` (new) | component | event-driven | `Video.svelte:738-848` (moved markup) + `components/toggle/Toggle.{svelte,type.ts}` (conventions) | exact (move) |
| `lib/components/video/VideoPlayButton.svelte` + `.type.ts` (new) | component | request-response (click) | `Video.svelte:803-813` (`Button variant="icon"`) | role-match |
| `lib/components/video/VideoLoopToggle.svelte` + `.type.ts` (new) | component | event-driven | `Video.svelte:827-834` (mute toggle Button) | role-match |
| `lib/components/video/Video.svelte` (modify → shell) | component | event-driven | itself | n/a |
| `lib/components/video/Video.type.ts` (modify) | type | n/a | itself | n/a |
| `lib/components/video/component-stores.svelte.ts` (modify: `loopPaused`) | store | state | itself + `lib/contexts/utils/persistedState.svelte.ts:53` `sessionStorageState` | exact |
| `lib/components/video/index.ts` (modify) | barrel | n/a | `components/button/index.ts` | exact |
| `lib/components/video/Video.svelte.test.ts` (new) | test (mount) | n/a | `components/button/Button.svelte.test.ts:1-35` + `layouts/main/Layout.svelte.test.ts:61-94` | exact |
| `lib/testing/media.ts` (new shared jsdom media stub) | test utility | n/a | `layouts/main/Layout.svelte.test.ts:80-94`; sibling `lib/testing/axe.ts` | exact |
| `lib/clientErrors/reporter.ts` (modify: `reportClientError`) | service | request-response | `reporter.ts:135-145` `reportNavigationError` | exact |
| `lib/clientErrors/reporter.test.ts` (extend) | test | n/a | itself `:1-77` | exact |
| `lib/layouts/main/Layout.svelte` (modify: `@container`, settings props) | layout | n/a | itself `:120-131` + `Header.svelte:70` (`ctx.appSettings.header.background`) | exact |
| `lib/layouts/main/Layout.svelte.test.ts` (modify: fake `appSettings.video`, stub comment) | test | n/a | itself `:28-39`, `:80-94` | exact |
| `packages/app-shared/src/data/customData.type.ts` (modify `VideoContent`) | model/type | n/a | itself `:212-240` | exact |
| `packages/app-shared/src/settings/videoSettings.ts` (new: `VIDEO_START_MODES`, `VIDEO_ALIGNMENTS`) | config constants | n/a | `packages/app-shared/src/settings/headerSettings.ts` | exact |
| `packages/app-shared/src/index.ts` (export the new module) | barrel | n/a | `index.ts:18` | exact |
| `packages/app-shared/src/settings/dynamicSettings.type.ts` (modify: `video`) | type | n/a | itself `:54-70` (`header`) | exact |
| `packages/app-shared/src/settings/dynamicSettings.ts` (modify: defaults) | config | n/a | itself `:19-23` | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` (modify: `video`) | schema | validation | itself `:97-103` (`header`) | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.test.ts` (extend) | test | n/a | itself `:324-345` | exact |
| `apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md` | docs | n/a | itself `:48-54` (`### header`) | exact |
| `apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md` | docs | n/a | itself `:59-61` (table rows) | exact |
| `apps/docs/.../generated/components/video/Video/+page.md` (+ new component pages) | generated docs | n/a | generated by `yarn workspace @openvaa/docs generate:component-docs` | generated |
| `apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json` (`components.video.*`) | i18n | n/a | `messages/en/components.json:146-166` | exact |
| `packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts` (modify) | seed template | batch | itself `:28-42`, `:220-237` | exact |
| `tests/tests/fixtures/shared/video.fixture.ts` (modify: locators, media route-fulfil) | E2E fixture | n/a | itself; `route.fulfill` in `tests/tests/fixtures/shared/invitationFlow.fixture.ts:562` | exact |
| `tests/tests/utils/testIds.ts` (modify: `shared.video*` ids) | test ids | n/a | itself `:734-735` | exact |
| `tests/tests/fixtures/media/*` (new WebM/VTT/JPEG) | binary fixtures | file-I/O | none (generated by `ffmpeg`) | **none** |
| `tests/tests/specs/perm/perm-question-video.spec.ts` (extend) | E2E spec | n/a | itself `:86-115` (scoped mobile describe), `:117-165` (re-seed + restore); `client-error-reporting.spec.ts:165-185`; `eperm07-term-trigger.spec.ts:143` | exact |
| `tests/playwright.config.ts` (CI-only WebKit project) | config | n/a | `tests/playwright.config.ts:413-423` (`PLAYWRIGHT_VISUAL` opt-in) | exact |
| `.github/workflows/main.yaml` (WebKit job/step) | CI config | n/a | `main.yaml:790-815` (visual-regression job) | exact |
| `scripts/assert-<video-webkit>-wiring.mjs` (optional guard) | assert script | n/a | `scripts/assert-a11y-scan-wiring.mjs` + `package.json:27` | role-match |
| `.planning/.../REQUIREMENTS.md`, `ROADMAP.md` (VIDEO-03 / SC 3 reword) | planning doc | n/a | — | n/a |

Unchanged consumers (verify only): `lib/contexts/layout/VideoController.svelte.ts:25-37` (`player.load(props)`), `lib/contexts/layout/layoutContext.svelte.ts:94-99` (`video.player?.togglePlay('pause')`), `lib/dynamic-components/topBarActions/VideoTranscriptAction.svelte` (`player.toggleTranscript()`), `layoutContext.type.ts:109-135`.

---

## Pattern Assignments

### `lib/components/video/Video.svelte` (shell, modify)

**Analog:** itself. Keep these anchors byte-stable or migrate consumers (D-15).

**Imports** (lines 76-88). Note the existing style: `#lib/...index.ts` aliases with extensions, relative sibling imports without extensions. New sibling modules follow the same relative form.
```svelte
  import { onDestroy, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { beforeNavigate } from '$app/navigation';
  import { videoPreferences } from './component-stores.svelte';
  import type { VideoContent } from '@openvaa/app-shared';
  import type { TrackingEvent } from '#lib/contexts/app/tracking/index.ts';
  import type { OptionalVideoProps, PlayButtonAction, VideoProps, VideoTrackingEventData } from './Video.type';
```

**Props with `$bindable` (lines 115-136)** — `aspectRatio = $bindable(1)` at :121 becomes optional (no default: fitted mode); `autoPlay = $bindable(true)` at :124 is superseded by the `startMode` prop; add `waitingSources`, `alignment`, `waitingLoop`, `startMode`. Keep the `eslint-disable-next-line no-useless-assignment` line above `mode` (:132-133).

**Component context** (lines 142-145) — Video is a base component and reads only the component context, never the app context:
```svelte
  const ctx = getComponentContext();
  const { t } = ctx;
  const locale = ctx.locale;
```

**Exported API to keep** (signatures): `togglePlay(action?: PlayButtonAction)` :427, `toggleSound(unmute?)` :441, `toggleCaptions(show?)` :451, `toggleTranscript(show?)` :464, `jump(steps)` :483, `gotoAndPlay(timepoint)` :501, `load(props: VideoContent & OptionalVideoProps): Promise<boolean>` :528. `load` resolves `false` when `!video` (:530) — `VideoController.svelte.test.ts` depends on that.

**Code to replace** (anti-patterns the audit fixes):
- `:518` `video.play().catch();` → `.then(resolve, classify)` (A1, Pattern 4 in RESEARCH).
- `:568-576` `setTimeout(225)` with no token (A26) and `togglePlay('play')` after it (loses user activation, Pitfall 2). Add a load token.
- `:206` `NodeJS.Timeout`, `:269` `clearTimeout` on an interval (A11) → move to the watchdog.
- `:711` `autoplay={...}` attribute plus programmatic play (A3).
- `:716` `preload="auto"` (A6).
- `:709` `onerror` on `<video>` only (A9): add on the last `<source>`.
- `:666-675` root sizing (A12/A13):
```svelte
<div
  data-testid="video"
  {...concatClass(
    restProps,
    'relative select-none touch-manipulation aspect-[var(--video-aspectRatio)] overflow-hidden rounded-b-md sm:rounded-t-md bg-accent'
  )}
  class:hidden={!hasContent}
  style:--video-aspectRatio={aspectRatio}
  style:max-height="min(36rem, calc(100vw / var(--video-aspectRatio))"
  style:min-width="min(100%, calc(36rem * var(--video-aspectRatio)))">
```
Keep `data-testid="video"`, `concatClass(restProps, ...)` and `class:hidden={!hasContent}` (the E2E fixture asserts hidden-not-destroyed). Swap `100vw` → `100cqw`; `--video-aspectRatio` = `measuredRatio ?? aspectRatio`; fitted mode uses a fixed height token and `object-cover` + `style:object-position={OBJECT_POSITION[alignment]}`.
- `:858-874` error panel: `role="status"` **and** `aria-live` (A10), `transition:fade` without a reduced-motion gate (A18), bare `✕` close button.
- `:665` comment-style precedent for markup comments; `:699` `<!-- bind: keep — ... -->` convention for bound refs.

**Style block** (lines 878-916) — `@reference "../../../tailwind-theme.css";` plus `:global(video::cue)` rules. These stay in the shell (222 owns captions).

---

### `lib/components/video/videoPlayback.ts` (utility, pure reducer)

**Analog:** `lib/utils/viewTransition.ts` — module docblock, a reduced-motion gate that reuses `prefersReducedMotion`, pure exported predicates with TSDoc.

**Gate pattern** (`viewTransition.ts:13`, `:24-30`):
```typescript
import { prefersReducedMotion } from './motion';

export function shouldAnimate(destUrl: URL | undefined): boolean {
  if (typeof document === 'undefined') return false;
  if (!('startViewTransition' in document)) return false;
  if (prefersReducedMotion()) return false;
  if (destUrl?.searchParams.get('notr') === '1') return false;
  return true;
}
```
Apply as `loopAllowed(...)`: SSR → `false`; `prefersReducedMotion()` (from `#lib/utils/motion.ts`, lines 1-9 below) → `false`; `navigator.connection?.saveData` → `false`; kill switch off → `false`. Keep the environment reads in one small gate function and the `transition(state, event)` reducer fully pure (no DOM), so the table test needs no stubs.

**Reduced-motion helper to reuse** (`lib/utils/motion.ts:1-9`):
```typescript
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
```
(If reactivity to a mid-session OS change is wanted, `svelte/motion`'s `prefersReducedMotion.current` — any test then needs the `matchMedia` stub from `Layout.svelte.test.ts:61-76`.)

**Closed-vocabulary pattern** for `PlaybackPhase` / rejection kinds: `as const` tuple + derived union, as in `packages/app-shared/src/settings/headerSettings.ts:1-9` and `lib/clientErrors/clientErrorReport.ts:36-39`:
```typescript
export const CLIENT_ERROR_KINDS = ['error', 'rejection', 'navigation'] as const;
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];
```

**Error-name read pattern** for `classifyPlayRejection` — copy `reporter.ts:241-245`:
```typescript
function errorName(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { name } = value as { name?: unknown };
  return typeof name === 'string' ? name : undefined;
}
```

**Naming:** do not reuse `waiting` for the loop (Pitfall 1: `status = 'waiting'` at `Video.svelte:198,708` means buffering).

---

### `videoPlayback.test.ts`, `videoSizing.test.ts`, `videoCues.test.ts` (table tests)

**Analog:** `lib/utils/viewTransition.test.ts:1-52`.

**House style for tables** (lines 13-15, 43-51) — array-of-arrays with a label first, `it.each` with `%s`, and an assertion message that says why the row matters:
```typescript
// Array-of-arrays + %s positional tokens is the repo's house style for table-driven specs, and it dissolves the quoted-object title that an object-shaped table would render.
const CASES: Array<[string, NavigationEnd | null, NavigationEnd | null, boolean]> = [
  [
    'closing the drawer — both params on `from`, none on `to`',
    { params: { entity: 'candidate', id: 'c-1' } },
    { params: {} },
    true
  ],
  ...
];

describe('isOverlayNavigation', () => {
  it.each(CASES)('%s → %s', (_label, from, to, expected) => {
    expect(
      isOverlayNavigation(from, to),
      expected ? '...why true matters...' : '...why false matters...'
    ).toBe(expected);
  });
});
```
Imports: `import { afterEach, describe, expect, it, vi } from 'vitest';` then the module under test by relative path (`./viewTransition`).

**`matchMedia` stub for the gate tests** — `lib/utils/motion.test.ts:10-16`:
```typescript
  // jsdom implements no `matchMedia`, so there is no method to spy on: stub the global instead.
  function stubMatchMedia(matches: boolean): void {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: matches && query === '(prefers-reduced-motion: reduce)' }) as MediaQueryList)
    );
  }
```
with `afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); })`. Use `vi.stubGlobal('navigator', ...)` or `Object.defineProperty(navigator, 'connection', ...)` the same way for `saveData`.

---

### `lib/components/video/videoSizing.ts` (utility, pure)

**Analog for the static alignment → CSS table:** `lib/layouts/main/Header.svelte:~50-56, 70` (closed-key `Record` lookup, never a dynamic class string):
```svelte
  const BACKGROUND_CLASS = {
    ...
    'base-300': 'bg-base-300'
  };
  ...
      BACKGROUND_CLASS[ctx.appSettings.header.background]
```
Apply: `const OBJECT_POSITION: Record<VideoAlignment, string> = { center: 'center', top: 'center top', 'top-left': 'left top', ... }`, unknown value → `center` (Security: CSS injection via `style:object-position`). Ratio guard: `videoWidth > 0 && videoHeight > 0 && Number.isFinite(w / h)`. The `VideoAlignment` type comes from `@openvaa/app-shared` (see `videoSettings.ts` below).

---

### `lib/components/video/videoCues.ts` (utility, extracted)

**Source to move verbatim:** `Video.svelte:584-640`. Parameterise on the track instead of the closure-captured `video`:
```typescript
  function getTrack(): TextTrack | undefined {
    return video?.textTracks?.[0];
  }
  function buildTranscript(): string | undefined {
    const track = getTrack();
    if (!track?.cues) return;
    ... // :598-624 continuation-merging logic
    return blocks.map((text) => `<p>${text}</p>`).join('\n');
  }
  function findCue(timepoint: number): number {
    const cues = getTrack()?.cues;
    if (!cues) throw new Error('No cues available.');
    for (let i = 0; i < cues.length; i++) {
      if (cues[i].startTime > timepoint) return i - 1;
    }
    return cues.length - 1;
  }
```
→ `buildTranscript(track: TextTrack | undefined)` and `findCue(cues: TextTrackCueList | ArrayLike<{ startTime: number }>, t)`. `stripQueryAndFragment` (:645-647), `getVideoType` (:652-655) and `isAtEnd` (:660-662, takes `duration`) can live here or in `videoSizing.ts`/tracking. Keep raw cue text interpolation; sanitising stays at render (`{@html sanitizeHtml(transcript)}` at :693, A28).

---

### `lib/components/video/useVideoTracking.svelte.ts` (runes class, extracted)

**Source logic:** `Video.svelte:326-387` (`beforeNavigate(endVideoEvent)`, `onMount(startVideoEvent)`, `startVideoEvent`, `endVideoEvent`, `addToEvent`). Key excerpt (:353-372) — keep the `Number.isFinite(duration)` guard and `stripQueryAndFragment`:
```typescript
  function endVideoEvent(): void {
    if (!event) return;
    const knownDuration = Number.isFinite(duration) ? duration : undefined;
    let endAt: VideoTrackingEventData['endAt'];
    if (atEnd) endAt = 'end';
    else if (knownDuration !== undefined) endAt = knownDuration !== 0 ? currentTime / knownDuration : 0;
    event.data = { ...event.data, src: stripQueryAndFragment(video?.currentSrc), duration: knownDuration, endAt,
      endMuted: muted, endWithTranscript: transcriptVisible, endWithCaptions: showCaptions };
    onTrack?.(event);
    event = undefined;
  }
```
Fix A27 here: `startWithCaptions`/`endWithCaptions` read the real `!textTracksHidden`, not the `showCaptions` prop (:345, :367).

**Class shape analog:** `lib/utils/wallClock.svelte.ts:1-58` — class with docblock usage example, `#private = $state(...)`, readonly getter, `start()`/`stop()` lifecycle called from the component's `onMount` return:
```typescript
export class WallClock {
  static readonly READ_INTERVAL_MS = 1_000;
  #now = $state(Date.now());
  readonly #onRead: ((now: number) => void) | undefined;
  #interval: ReturnType<typeof setInterval> | undefined;
  constructor(onRead?: (now: number) => void) { this.#onRead = onRead; }
  get now(): number { return this.#now; }
  start(): void { if (this.#interval !== undefined) return; ... }
  stop(): void { if (this.#interval === undefined) return; clearInterval(this.#interval); ... }
}
```
Pass the media state in as getters (a `() => ({ currentTime, duration, muted, ... })` accessor) so the class does not capture stale values (Context Destructuring Rule spirit). `beforeNavigate` must still be registered during component init — keep the call in the shell and delegate to the instance.

---

### `lib/components/video/useVideoErrorWatchdog.svelte.ts` (runes class, extracted)

**Source logic:** `Video.svelte:189-278` (constants `ERROR_DELAY = 4000` :101, `ERROR_CHECK_INTERVAL = 1005` :105; `setShouldPlay`, `initErrorChecking`, `clearErrorChecking`, the `$effect` on `atEnd`, `onDestroy(clearErrorChecking)`). Core loop (:246-264):
```typescript
    errorCheckInterval = setInterval(() => {
      if (transcriptVisible) { clearErrorChecking(); return; }
      if (currentTime != lastPlaying.videoTime) {
        lastPlaying = { time: Date.now(), videoTime: currentTime };
      }
      if (!shouldPlay || Date.now() - lastPlaying.time < ERROR_DELAY) { status = 'normal'; return; }
      status = 'error';
      addToEvent({ error: true });
    }, ERROR_CHECK_INTERVAL);
```
**Interval lifecycle analog:** `wallClock.svelte.ts:24, 39-58` — `ReturnType<typeof setInterval>`, `clearInterval`, idempotent `start`/`stop`. Rename statuses to `'normal' | 'buffering' | 'error-pending' | 'error'` (Pitfall 1). Expose an `onError` callback so the shell can route to tracking (`addToEvent({ error: true })`) and `reportClientError`.

---

### `VideoControls.svelte`, `VideoPlayButton.svelte`, `VideoLoopToggle.svelte` (+ `.type.ts`)

**Markup source for VideoControls:** `Video.svelte:738-848` (tap zones :741-763, icon row :766-836, progress bar :839-847). Fix A14 (label/`aria-valuemax` NaN), A15 (middle zone sr-only says `jumpBack` at :755).

**Icon button pattern** (`Video.svelte:803-813`) — the template for the central play button and the loop toggle; `text` gives `aria-label`/`title`:
```svelte
          <Button
            variant="icon"
            color="white"
            icon={playButtonAction}
            onclick={() => {
              tryUnmute();
              togglePlay();
            }}
            text={t(`components.video.${playButtonAction}`)}
            class="relative rounded-full bg-white/30 {togglePlayPressed ? 'bg-white' : ''} active:bg-white" />
```
For the loop toggle (D-04, WCAG 2.2.2) copy the stateful-icon form of the mute toggle (:828-834): `icon={loopPaused ? 'play' : 'pause'}` / `text={t(\`components.video.${loopPaused ? 'resumeLoop' : 'pauseLoop'}\`)}`. It must be keyboard-reachable (no `tabindex="-1"`, not `aria-hidden`). The central play button (D-06) is large, labelled, and shows in the `poster` phase; no `aria-live`.

**`.type.ts` convention:** `components/toggle/Toggle.type.ts:1-17`:
```typescript
import type { SvelteHTMLElements } from 'svelte/elements';
import type { IconName } from '#lib/components/icon/index.ts';

export type ToggleProps = SvelteHTMLElements['fieldset'] & {
  /**
   * The aria label for the toggle.
   */
  label: string;
  ...
};
```
**`@component` docstring convention:** `components/toggle/Toggle.svelte:1-12` (`### Properties`, `### Bindable properties` lists — the docs generator reads it). Root element forwards `class` with `concatClass(restProps, '...')` as `Video.svelte:668-671` does.

---

### `lib/components/video/component-stores.svelte.ts` (modify)

**Analog:** itself (lines 1-24) plus `lib/contexts/utils/persistedState.svelte.ts:42-55`.
```typescript
let prefs = $state({
  muted: false,
  textTracksHidden: false,
  transcriptVisible: false
});

export const videoPreferences = {
  get current(): typeof prefs { return prefs; },
  set(v: typeof prefs): void { prefs = v; },
  update(fn: (p: typeof prefs) => typeof prefs): void { prefs = fn(prefs); }
};
```
Fix Pitfall 7 / A25: initialise `textTracksHidden` and `transcriptVisible` as `undefined` (typed `boolean | undefined`) so `?? !showCaptions` (`Video.svelte:160`) and `?? showTranscript` (`:284`) fall back. For `loopPaused` (Open Question 4 — research recommends tab session), use the existing helper rather than hand-rolling storage:
```typescript
export function sessionStorageState<TValue>(key: string, defaultValue: TValue): PersistedState<TValue> {
  return storageState('sessionStorage', key, defaultValue);
}
```
Usage precedent: `lib/contexts/voter/voterContext.svelte.ts:17, 67` — `#firstQuestionId = sessionStorageState('voterContext-firstQuestionId', null as Id | null);`. It is `browser`-gated (SSR → default) and exposes the same `{ current, set, update }` handle. Update the module docblock (:1-6) — it currently says nothing is persisted.

---

### `lib/components/video/Video.svelte.test.ts` (new mount test)

**Analog 1 (mount harness):** `components/button/Button.svelte.test.ts:1-35`:
```typescript
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { Button } = await import('.');

let teardown: Array<() => void> = [];
afterEach(() => { for (const fn of teardown.reverse()) fn(); teardown = []; });

function render(props: Record<string, unknown>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = mount(Button as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => { unmount(mounted); target.remove(); });
  return target.firstElementChild as HTMLElement;
}
```
Add `locale: 'en'` to the fake component context (Video reads `ctx.locale`, `Video.svelte:145`). `$app/navigation` (`beforeNavigate`) resolves through `lib/testing/__mocks__/app-navigation.ts`.

**Analog 2 (media + matchMedia stubs):** `layouts/main/Layout.svelte.test.ts:61-94` — see `lib/testing/media.ts` below. Rejection tests: `media.play = () => Promise.reject(new DOMException('x', 'NotAllowedError'))`; metadata: `Object.defineProperty(el, 'videoWidth', { value: 640 })` then `el.dispatchEvent(new Event('loadedmetadata'))` (Pitfall 9).

**Analog 3 (a11y):** `lib/testing/axe.ts:18-24` `expectNoAxeViolations(target)`; used by `components/ranking/RankingDisplay.svelte.test.ts`.

Use fake timers for `load()` (`vi.useFakeTimers()` / `vi.advanceTimersByTime`, as `Layout.svelte.test.ts:107, 129`). Assert on the DOM (Button test docblock: "Assertions are on the DOM, never on component state").

---

### `lib/testing/media.ts` (new shared jsdom media stub)

**Source to extract:** `layouts/main/Layout.svelte.test.ts:80-94`:
```typescript
/** jsdom implements no media playback: `play()` returns `undefined` instead of a promise, and the layout's `Video` chains `.catch()` on it. */
const media = HTMLMediaElement.prototype;
const originalMedia = { play: media.play, pause: media.pause, load: media.load };

beforeAll(() => {
  media.play = () => Promise.resolve();
  media.pause = () => undefined;
  media.load = () => undefined;
});

afterAll(() => {
  media.play = originalMedia.play;
  media.pause = originalMedia.pause;
  media.load = originalMedia.load;
});
```
Export e.g. `stubMediaPlayback(play?: () => Promise<void>)` returning a restore function; keep the docblock style of the sibling `lib/testing/axe.ts:1-17` (one TSDoc paragraph explaining why jsdom needs it). Rewrite the comment so it no longer names `.catch()` (comment hygiene: describe the code as it is). Also consider moving the `matchMedia` stub (`Layout.svelte.test.ts:61-76`) here.

---

### `lib/clientErrors/reporter.ts` (modify: `reportClientError`)

**Analog:** the existing page-reporter wrapper, `reporter.ts:124-145`:
```typescript
/** The page's reporter, created when it is first installed. */
let pageReporter: ClientErrorReporter | undefined;

export function reportNavigationError(error: unknown, routeId: string | null, status: number): void {
  pageReporter ??= createClientErrorReporter();
  pageReporter.reportNavigationError(error, routeId, status);
}
```
Add a method to the `ClientErrorReporter` type (:35-48) and the returned object (:106-121), mirroring `onRejection` (:102-104):
```typescript
  function onRejection(event: PromiseRejectionEvent): void {
    report('rejection', event.reason, page.route.id);
  }
```
→ `reportCaught(error, kind: 'rejection' | 'error')` calls `report(kind, error, page.route.id)`. Do **not** add a `ClientErrorKind` (closed vocabulary at `clientErrorReport.ts:36`, re-scrubbed server-side). `report` (:69-84) already drops `AbortError`, dedups by fingerprint and caps at `MAX_REPORTS_PER_PAGE`. A `MediaError` has no `name`: wrap it as `Object.assign(new Error(), { name: 'MediaErrSrcNotSupported' })` (names must match `ERROR_TYPE_PATTERN`). Update the module docblock "What it catches" (:4-6) to name the explicit export.

**Test analog:** `reporter.test.ts:20-77` — `fetchStub = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))`, `vi.stubGlobal('fetch', fetchStub)`, `page.route.id = VOTER_ROUTE`, `sentBodies()` helper parsing `fetchStub.mock.calls`. Add cases: caught `NotSupportedError` sent once with `kind: 'rejection'`; `AbortError` dropped; wrapped media error typed by name with no message.

---

### `lib/layouts/main/Layout.svelte` (modify)

**Analog:** itself, `:120-131`:
```svelte
      <!-- Video -->
      <div
        class="flex max-h-dvh w-screen justify-center overflow-hidden transition-all sm:mt-[1.75rem] sm:w-full sm:grow-0"
        class:!max-h-[0]={!video.show}
        inert={!video.show}>
        <Video
          bind:this={video.player}
          bind:mode={video.mode}
          onTrack={({ data }) => track('video', data)}
          hideControls={['transcript']}
          class="transition-opacity {video.show ? '' : 'opacity-0'}" />
      </div>
```
Add `@container` (inline-size, **not** `@container-size`, Pitfall 3) to this wrapper. Pass settings as props, read inside the template so they track:

**Settings read pattern** (`Header.svelte:70`): `BACKGROUND_CLASS[ctx.appSettings.header.background]` — i.e. keep a non-destructured `ctx`. Layout currently destructures only stable members (`const { t, track } = getAppContext();` at :45); add `const appCtx = getAppContext();` (or reuse) and write `waitingLoop={appCtx.appSettings.video?.waitingLoop}` / `startMode={appCtx.appSettings.video?.startMode}` in the markup. Never `const { appSettings } = getAppContext()` (Context Destructuring Rule).

### `lib/layouts/main/Layout.svelte.test.ts` (modify)

Fake app context at `:28-39` has `appSettings: { header: { background: 'base-200' } }` — add `video: { waitingLoop: true, startMode: 'autoplay' }` (or make Layout tolerate absence with `?.`). Replace the media stub block `:80-94` with the shared `lib/testing/media.ts` helper.

---

### `packages/app-shared/src/data/customData.type.ts` (modify `VideoContent`, lines 212-240)

**Analog:** itself — each member has a one-line TSDoc:
```typescript
  /**
   * The aspect ratio of the video. This is needed so that the component can be sized correctly even before the data is loaded.
   */
  aspectRatio: number;
  /**
   * Optional transcript text for the video as a HTML string. If empty, `captions` will be used instead.
   */
  transcript?: string;
```
→ `aspectRatio?: number` (reword: with it the box takes the ratio and the measured one replaces it; without it the box fills its container), `waitingSources?: Array<string>`, `alignment?: VideoAlignment` (import type from `../settings/videoSettings` or define the tuple in the data module). `LocalizedVideoContent` follows automatically.

### `packages/app-shared/src/settings/videoSettings.ts` (new)

**Analog:** `packages/app-shared/src/settings/headerSettings.ts:1-9` (exact shape):
```typescript
/**
 * The base shades of the theme the header's background can be.
 */
export const HEADER_BACKGROUNDS = ['base-100', 'base-200', 'base-300'] as const;

/**
 * A base shade of the theme the header's background can be.
 */
export type HeaderBackground = (typeof HEADER_BACKGROUNDS)[number];
```
→ `VIDEO_START_MODES = ['autoplay', 'click'] as const` / `VideoStartMode`, and `VIDEO_ALIGNMENTS = ['center','top','bottom','left','right','top-left','top-right','bottom-left','bottom-right'] as const` / `VideoAlignment`. Export from `packages/app-shared/src/index.ts` next to line 18 (`export * from './settings/headerSettings';`). No `.js` extensions on internal imports.

### `dynamicSettings.type.ts` / `dynamicSettings.ts` (modify)

**Type analog** (`dynamicSettings.type.ts:5, 54-70`): `import type { HeaderBackground } from './headerSettings';` and a top-level member whose fields each carry TSDoc:
```typescript
  /**
   * Settings related to the actions in the app header.
   */
  header: {
    /**
     * Whether to show the feedback icon by default in the header.
     */
    showFeedback: boolean;
    ...
    background: HeaderBackground;
  };
```
→ `video: { waitingLoop: boolean; startMode: VideoStartMode }`.

**Defaults analog** (`dynamicSettings.ts:19-23`):
```typescript
  header: {
    showFeedback: true,
    showHelp: true,
    background: 'base-300'
  },
```
→ `video: { waitingLoop: true, startMode: 'autoplay' }` (D-02: no change for existing deployments).

### `storedSettings.schema.ts` (modify) and its test

**Schema analog** (`storedSettings.schema.ts:7, 97-103`):
```typescript
import { HEADER_BACKGROUNDS } from '../../settings/headerSettings';
...
  header: z
    .strictObject({
      showFeedback: z.boolean().optional(),
      showHelp: z.boolean().optional(),
      background: z.enum(HEADER_BACKGROUNDS).optional().catch(undefined)
    })
    .optional(),
```
→ `video: z.strictObject({ waitingLoop: z.boolean().optional(), startMode: z.enum(VIDEO_START_MODES).optional().catch(undefined) }).optional()`. Decide `.catch(undefined)` (tolerant, as `header.background`) vs strict enum rejection (RESEARCH suggests a wrong-enum test); `header.background` precedent is tolerant.

**Test analog** (`storedSettings.schema.test.ts:324-345`, plus the shipped-defaults guard at `:17`, which fails until the schema has `video`):
```typescript
describe('StoredSettingsSchema — header.background and the discarded headerStyle', () => {
  it('accepts each base shade as `header.background`', () => { ... StoredSettingsSchema.safeParse({ header: { background } }) ... });
  it('parses a shade it does not know as absent, keeping the rest of `header`', () => {
    const result = StoredSettingsSchema.safeParse({ header: { showHelp: false, background: 'primary' } });
    expect(result.data?.header).toEqual({ showHelp: false, background: undefined });
  });
```
Add a LEVEL-2 unknown-key rejection for `video` in the style of `:125` and extend the file docblock list (`:4`).

### Docs (two app-settings pages)

**Publishers guide** (`publishers-guide/app-settings/+page.md:48-54`):
```markdown
### `header`

Settings related to the actions in the app header.

- `showFeedback`: Whether to show the feedback icon by default in the header. Default: `true`.
- `background`: The base shade ... Default: `base-300`.
```
**Developers guide table** (`developers-guide/configuration/app-settings/+page.md:59-61`):
```markdown
| `header.background`                                        | `'base-300'`                               | `base-100`, `base-200` or `base-300`                                                   |
```
→ add `### \`video\`` section and `video.waitingLoop` / `video.startMode` rows (keep the column padding). Regenerate component docs with `yarn workspace @openvaa/docs generate:component-docs` after the `@component` docstrings change.

### i18n catalogs (`apps/frontend/messages/*/components.json`)

**Analog:** `messages/en/components.json:146-166` — `components.video` is an alphabetically ordered flat object (`"captions"`, `"error"`, ..., `"video"`). Add new keys (e.g. `pauseLoop`, `resumeLoop`, `playVideo`; fix or replace the misspelt `progessbarLabel` "Time remaining" → elapsed wording per A14) in all 7 locales `da,en,et,fi,fr,lb,sv`. Gates: `yarn assert:i18n-catalog-namespaces`, `lib/i18n/tests/translations.test.ts`.

---

### `packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts` (modify)

**Analog:** itself `:28-42`:
```typescript
const P = 'e2e-perm-qvid-';

/**
 * A placeholder `VideoContent`. Distinct titles per carrier so a spec can disambiguate which question's video rendered. ...
 */
function placeholderVideo(label: string): VideoContent {
  return {
    title: `[VIDEO-${label}] Placeholder question video ${label}`,
    sources: [`/e2e-placeholder/${label}.webm`, `/e2e-placeholder/${label}.mp4`],
    captions: `/e2e-placeholder/${label}.vtt`,
    poster: `/e2e-placeholder/${label}-poster.jpg`,
    aspectRatio: 16 / 9
  };
}
```
Carriers at `:135` (q1), `:156` (q3), `:177` (q5): `custom_data: { video: placeholderVideo('q1') }`. Add an options arg (`{ waitingSources?, aspectRatio?, alignment? }`) so one carrier gets a loop and one is fitted; keep titles `[VIDEO-…]` and `[QU1-VIDEO]` stable (spec pins them). Settings override goes in `app_settings.fixed[0].settings` (`:220-237`) by spreading `MINIMAL_BASE_APP_SETTINGS`. Update the docblock ("No real network is hit") if media fixtures are served. Check `packages/dev-seed/tests/templates/*` for settings snapshots (`base-app-settings.test.ts:110`).

---

### `tests/tests/fixtures/shared/video.fixture.ts` (modify) and `testIds.ts`

**Analog:** itself `:23-57` — `VideoFixture` interface with TSDoc per member, `createVideoReader(page)` factory, testid-only locators, docblock "Rigidity contract" (no `expect.soft`, no try/catch around `expect`):
```typescript
export function createVideoReader(page: Page): VideoFixture {
  const video = page.getByTestId(testIds.shared.video);
  return {
    video,
    async expectVideo(present: boolean): Promise<void> {
      if (present) {
        await expect(video).toBeVisible();
      } else {
        await expect(video).toBeHidden();
      }
    }
  };
}
```
Add `playButton`, `loopToggle`, `loop` locators. Test ids go beside `testIds.ts:734-735`:
```typescript
    // Generic Video component root <div> testid (Video.svelte). ...
    video: 'video',
```
→ `videoPlayButton: 'video-play-button'`, `videoLoopToggle: 'video-loop-toggle'`, `videoLoop: 'video-loop'`, each with a one-line comment naming the component.

**Media route-fulfil:** analog `tests/tests/fixtures/shared/invitationFlow.fixture.ts:562` (`return route.fulfill({...})`) and `headerLogout.fixture.ts:477-513` (`page.route` with a predicate). Serve `tests/tests/fixtures/media/*` for `**/e2e-placeholder/**` with `route.fulfill({ path })`; verify range requests red-first (RESEARCH § Media fixtures).

### `tests/tests/specs/perm/perm-question-video.spec.ts` (extend)

**Scoped-describe analog** (`:86-115`): `test.use(phoneUse(COMMON_PHONE))` inside its own `test.describe` with `mode: 'serial'`, so mobile emulation does not leak to siblings. Reuse `walkUntilQuestionsIntro(page)` + `categoryStart.dispatchEvent('click')` to reach q1 (`:93-113`).

**Settings re-seed + restore analog** (`:117-154`):
```typescript
  let client: SupabaseAdminClient;
  test.afterAll(async () => {
    if (client) {
      await client.updateAppSettings({ contestantApp: { questions: { hideVideo: false } } });
    }
  });
  ...
    client = new SupabaseAdminClient();
    await client.updateAppSettings({ contestantApp: { questions: { hideVideo: true } } });
```
→ `video: { startMode: 'click' }` / `video: { waitingLoop: false }`, restored in `afterAll`.

**Reduced motion analog:** `tests/tests/specs/voter/eperm07-term-trigger.spec.ts:139-144` — `await page.emulateMedia({ reducedMotion: 'reduce' });` kept in a module-scope helper so the test body has no conditional (`playwright/no-conditional-in-test`). Add the in-page control assertion from RESEARCH (`matchMedia(...).matches === true`).

**Client-error request assertion analog:** `tests/tests/specs/ops/client-error-reporting.spec.ts:23, 165-185`:
```typescript
const CLIENT_ERROR_PATH = '/api/client-error';
...
    const answered = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === CLIENT_ERROR_PATH &&
        response.request().method() === 'POST' &&
        isReport(response.request().postData() ?? '', nonce),
      { timeout: TIMEOUTS.slowPage }
    );
```
`play()` rejection stub via `page.addInitScript` (no existing analog in `tests/`; use RESEARCH § Code Examples). New tests must not change the 4 existing titles.

### `tests/playwright.config.ts` (CI-only WebKit project, D-17)

**Analog:** the opt-in gate, `:413-423`:
```typescript
  ...(process.env.PLAYWRIGHT_VISUAL
    ? [
        {
          name: 'visual-regression',
          testDir: './tests/specs/visual',
          use: { ...devices['Desktop Chrome'] },
          dependencies: ['data-setup-base', 'auth-setup']
        }
      ]
    : []),
```
→ `...(process.env.PLAYWRIGHT_WEBKIT ? [{ name: 'perm-question-video-webkit', testDir: './tests/specs/perm', testMatch: /perm-question-video\.spec\.ts/, use: { ...devices['Desktop Safari'] /* or iPhone */ }, dependencies: [<the perm setup name>] }] : [])`. Perm projects are built by a helper (`:200-232`: setup / teardown / spec triple, `use: { ...devices['Desktop Chrome'], ... }`) — the WebKit variant must depend on `perm-question-video`'s setup project, not re-seed. Update the "SOURCE OF TRUTH" gate prose block (`:384-388`) and the OPT-IN list in the file docblock.

### `.github/workflows/main.yaml` (WebKit job)

**Analog:** the visual-regression job, `:790-815` — `yarn playwright install --with-deps` (`:792`), `yarn build`, `supabase start`, `tests/scripts/ci-write-local-keys.sh`, then:
```yaml
      - name: "Run visual regression tests (blocking)"
        run: PLAYWRIGHT_VISUAL=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/ci-visual --no-db-reset --no-watch --project visual-regression
```
plus the `upload-artifact@v7` step with `if: always()`.

### Optional wiring guard

**Analog:** `scripts/assert-a11y-scan-wiring.mjs` (311 lines; header `:1-30` lists numbered checks against `tests/playwright.config.ts`), wired as `"assert:a11y-scan-wiring": "node scripts/assert-a11y-scan-wiring.mjs"` in root `package.json:27` and chained into `lint:check` (`:64`) and `test:e2e` (`:58`). A smaller check that the WebKit project is gated by the env var **and** that `main.yaml` sets it fits the same mould.

---

## Shared Patterns

### Reduced-motion gate
**Source:** `apps/frontend/src/lib/utils/motion.ts:1-9`, consumed by `lib/utils/viewTransition.ts:13, 27`
**Apply to:** `videoPlayback.ts` (loop gate), `Video.svelte` error-panel transition (A18; or use Tailwind `motion-reduce:` variant for CSS)

### Error reporting through the relay
**Source:** `apps/frontend/src/lib/clientErrors/reporter.ts:124-145` (page reporter singleton), `:69-84` (`report` with AbortError drop, dedup, cap)
**Apply to:** shell play-rejection handler (`kind === 'other'`), last `<source>` `onerror`, `<video>` `onerror`. `NotAllowedError` → `log.debug(...)` only.

### Logging
**Source:** `import { log } from '@openvaa/app-shared';` — e.g. `lib/components/input/QuestionInput.svelte:73` `log.debug(\`...\`)`, `lib/components/modal/drawerHost/drawerHostState.svelte.ts:11`
**Apply to:** the `NotAllowedError` branch. Never `console.debug`.

### Reading app settings without destructuring
**Source:** `apps/frontend/src/lib/layouts/main/Header.svelte:70` (`ctx.appSettings.header.background` read in markup)
**Apply to:** `Layout.svelte` passing `video.waitingLoop` / `video.startMode` to `<Video>`. Video itself reads only `getComponentContext()`.

### Component conventions
**Source:** `components/toggle/Toggle.svelte:1-12` (`@component` docstring), `components/toggle/Toggle.type.ts:1-17` (`SvelteHTMLElements[...] & {...}` with TSDoc), `components/button/index.ts:1-2` (barrel: `export { default as X } from './X.svelte'; export * from './X.type';`), `concatClass(restProps, '...')` at `Video.svelte:668`
**Apply to:** `VideoControls`, `VideoPlayButton`, `VideoLoopToggle`; add them to `components/video/index.ts` (currently 2 lines: `Video` + `Video.type`).

### Closed vocabularies
**Source:** `packages/app-shared/src/settings/headerSettings.ts:1-9`; `lib/clientErrors/clientErrorReport.ts:36-39`
**Apply to:** `VIDEO_START_MODES`, `VIDEO_ALIGNMENTS`, playback phases, rejection kinds; schema uses `z.enum(TUPLE)`.

### Runes classes for stateful helpers
**Source:** `apps/frontend/src/lib/utils/wallClock.svelte.ts:1-58`; `lib/contexts/layout/VideoController.svelte.ts:14-38` (public `$state` fields, arrow-function method that survives detaching)
**Apply to:** `useVideoTracking.svelte.ts`, `useVideoErrorWatchdog.svelte.ts`.

### Jsdom test stubs
**Source:** `layouts/main/Layout.svelte.test.ts:61-76` (matchMedia), `:80-94` (media prototype); `utils/motion.test.ts:10-16` (`vi.stubGlobal`)
**Apply to:** `Video.svelte.test.ts`, `videoPlayback.test.ts`, `Layout.svelte.test.ts`, via the new `lib/testing/media.ts`.

### Comment hygiene
All new comments under `apps/`, `packages/`, `tests/`: no `D-NN`, no `.planning/` paths, no history ("previously…"). Several existing docblocks being touched contain such text and must be rewritten as they move (e.g. `Layout.svelte.test.ts:80` names `.catch()`; `component-stores.svelte.ts` says "NOT persisted").

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `tests/tests/fixtures/media/*` (WebM, VTT, JPEG) | binary fixtures | file-I/O | No media fixtures exist in `tests/`; generate with `/usr/bin/ffmpeg` (RESEARCH § Media fixtures); WebM first (Pitfall 10) |
| spike `VideojsVideo.svelte` (`@videojs/html` 10.x, D-16) | component | event-driven | No custom-element player exists; throwaway branch only, never merged; its contract is the `Video.svelte` exported API listed above. Install behind a human-verify checkpoint (slopcheck not run) |
| `221-AUDIT.md` | planning doc | n/a | No prior audit doc format in code; seed it from RESEARCH § Audit Seed Findings (A1–A30) with columns id / area / severity / evidence / disposition (`fix-in-221` / `fix-in-222` / `accepted` + reason). Replace A30 "Vidstack" with the Video.js 10 spike per D-16 |
| `page.addInitScript` play-rejection / `saveData` stubs | E2E helper | n/a | Not used anywhere in `tests/` yet; use RESEARCH § Code Examples |

## Metadata

**Analog search scope:** `apps/frontend/src/lib/{components,contexts,layouts,clientErrors,utils,testing}`, `packages/app-shared/src/{settings,data}`, `packages/dev-seed/src/templates/e2e/perm`, `tests/tests/{fixtures,specs,utils}`, `tests/playwright.config.ts`, `.github/workflows/main.yaml`, `scripts/`, `apps/docs/src/routes/(content)`, `apps/frontend/messages/en`
**Files scanned:** ~45
**Pattern extraction date:** 2026-12-13
