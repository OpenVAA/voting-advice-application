# Phase 221 — Video.js 10 spike notes (plan 221-05)

**Subject:** `@videojs/html` 10.9.0 (Video.js 10, D-16 in place of the deprecated Vidstack).
**Where:** throwaway worktree `/home/user/vaa-spike-221`, branch `spike/221-videojs` from `1c33f31aa`. Never pushed; removed with its branch at the end of the plan.
**Time box:** 4 h of execution. Spike work started 2026-12-13T15:39:08Z (the earlier install attempt that hit the age gate is not counted); checks finished 2026-12-13T15:47:36Z by the host clock. Well inside the box; all nine checks ran.

## Install and approvals

- Package legitimacy (Task 1): the user approved `@videojs/html@10.9.0` after the registry check. Pinned with `--exact`.
- Integrity: the registry's `dist.integrity` and a fresh `npm pack` both give `sha512-/qa5/PXbCyTJEEXke1y7aI/aZ8mc2DIE8LUjPXCnVO3oe3SPfDgqBIks+GmI8KUscVrZXrkYjTilhfqpK4KPvA==`, equal to the approved hash; the unpacked tarball is byte-identical (`diff -r`) to the installed `node_modules/@videojs/html`.
- Age gate: the repo's `.yarnrc.yml` has `npmMinimalAgeGate: 7d`; 10.9.0 is 2 days old. The user chose "override gate for 10.9.0", scoped to the throwaway worktree. Applied only in the worktree's `.yarnrc.yml` (never committed to the phase branch, deleted with the worktree): `npmPreapprovedPackages: ['@videojs/*', 'video.js@10.9.0']`. The main tree's `.yarnrc.yml` was not touched.
  - The second entry was needed because `@videojs/core@10.9.0` depends on the unscoped `video.js@10.9.0` (same repository, github.com/videojs/video.js; 48 KB; no install scripts; per the package's own docs "the `video.js` package on npm contains no player"). It is part of the same approved 10.9.0 release, and it is narrower than the user's alternative (`YARN_NPM_MINIMAL_AGE_GATE=0` for the add), which would have let it through as well.
- Dependency footprint: 15 packages added (+23.98 MiB on disk). `@videojs/html` unpacked 14.3 MB; runtime deps `core`, `media`, `spf`, `element`, `store`, `utils`, `native-hls-video` (all 10.9.0) plus `@lit/context`, `@lit/reactive-element`, `@lit-labs/ssr-dom-shim`, `@svta/cml-*`, `signal-polyfill`. **20 optional peer dependencies** (`@videojs/mux-*`, `hlsjs-video`, `dash-video`, `youtube-video`, …), none needed for MP4/WebM.
- Release cadence: 10.0.0 GA 2026-10-01, then 10.1 … 10.9 by 2026-12-11 — nine minors in ten weeks.

## Prototype

`apps/frontend/src/lib/components/video/VideojsVideo.svelte` (worktree only): `<video-player><video-skin><video>…</video></video-skin></video-player>` with static imports of `@videojs/html/video/player`, `/video/skin` and `/media/background-video`. Same contract as `Video`: exported `load`, `togglePlay`, `toggleTranscript` (plus `jump`, `toggleSound`, `toggleCaptions`, `gotoAndPlay`), `bind:mode`, `bind:atEnd`, `onTrack`. Mounted in place of `Video` in `Layout.svelte`, and on a scratch `/spike-vjs` route for interaction checks (the Layout wrapper is collapsed until `VideoController.load` shows it). Player state read through `player.store` (`subscribe`, `play`, `pause`, `seek`, `setMuted`, `toggleSubtitles`, `watchTextCues`, `textCues`). `svelte-check`: 0 errors. Fixtures: an 8 s 320×180 test clip (WebM + MP4), the 221-04 9:16 loop and poster, a 3-cue VTT and a 2-cue SRT.

Checks run by a Chromium (Playwright 1243 build) script against the worktree dev server on `FRONTEND_PORT=5273`, plus one jsdom Vitest file.

| # | Check | Result | Evidence |
|---|-------|--------|----------|
| 1 | SSR renders, hydration clean | pass | `curl /` → 200; SSR HTML contains `<video-player class="block w-full">`, `<video-skin … style="aspect-ratio: 1;">`, `<video playsinline preload="metadata" crossorigin="anonymous">` (light DOM only, no declarative shadow DOM — the skin's shadow root and controls appear only after upgrade). Client: `video-player`, `video-skin`, `background-video` defined, skin shadow root present, **0 console errors/warnings, 0 page errors**. Production `vite build` (SSR + client) passes with the static imports. |
| 2 | `load(VideoContent)` swaps sources, poster, track; `VideoController` semantics | pass | `load` → `true`; `currentSrc …/spike/main.webm`, poster set, one `captions` track `showing` with 3 cues; second `load` with another source and no captions → `currentSrc …/spike/loop.webm`, 0 tracks, previous tracking event ended (1 tracked). `VideoController.svelte.test.ts` passes unchanged (it mocks the player). `load` returns `false` without the element (guard on `video`/`player`). |
| 3 | Transcript mode, `toggleTranscript` | pass | `toggleTranscript()` shows the transcript panel, pauses the player, builds the transcript from `store.textCues` (`"Cue oneCue twoCue three"`); `toggleTranscript(false)` hides it; `bind:mode` follows. The packaged skin cannot host a transcript button: its markup is private ("Styles cannot reach controls inside a packaged skin"); adding one means ejecting the skin source (Shadcn registry). |
| 4 | ±1 cue jump through the library's text-track API | pass | `store.watchTextCues({ kind: ['captions','subtitles'] })` + `store.textCues` + `store.seek`: from 0.5 s, +1 → 2.0, +1 → 4.5, −1 → 2.0 (cue starts 0 / 2 / 4.5). Our own buttons sit outside the skin for the reason in check 3. |
| 5 | `onTrack` fields | pass | Event: `startMuted: true, startWithTranscript: false, startWithCaptions: true, jump: "1,", toggleTranscript: "true,false,", src, duration: 8.018, endAt: 0.249, endMuted, endWithTranscript, endWithCaptions` — the `VideoTrackingEventData` fields, `endWithCaptions` now from the real `subtitlesShowing` (A27). `ended`/`error` come from the `<video>` events as today. |
| 6 | Muted waiting loop, then main with sound on press | pass | Default autoplay policy: `<background-video>` overlay playing, muted, main paused; a real click on our "Play with sound" removes the loop and the main plays unmuted (`paused: false, muted: false`), no rejection. **The library contributes nothing here:** the loop is a second element outside the player store, i.e. our native two-element design (Decision 1) with a library element in it. `<background-video>` has no reduced-motion or pause handling of its own (its guide leaves the motion control and `prefers-reduced-motion` to the app). |
| 7 | `play()` rejection observable, our play button shown | pass (with caveat) | `HTMLMediaElement.prototype.play` stubbed to reject: `store.play()` rejects with `NotAllowedError`, caught, our button shown with `data-error="NotAllowedError"`; `store.paused: true`. Caveat: **`store.error` stays `null`** (the autoplay guide: "there is no error state to handle"), so classification and reporting (A1, D-07) stay our code, and the skin keeps its own centre and bar play buttons next to ours. |
| 8 | Captions: SRT per locale, user styling, native track in iOS fullscreen | fail (no gain over native) | SRT: a `.srt` `<track>` loads `mode: showing` with **0 cues** — no SRT parser anywhere in the packages (A22 stays our work). Rendering: "The browser renders the cues. Style them with the `::cue` pseudo-element" (captions guide); the skin only nudges `video::-webkit-media-text-track-container` (`global.css`). No app-rendered caption layer, so no styling hook beyond what native has (A20). Per locale: plain `<track>` elements plus `selectSubtitlesTrack`/`media-captions-radio-group` — the same `textTracks` native gives. iOS fullscreen (`@videojs/core/dist/dom/presentation/fullscreen.js`): without the element Fullscreen API it calls `webkitSetPresentationMode('fullscreen')` on the `<video>`; the system player then draws the native track, exactly as a native player would (A29 unchanged). |
| 9 | a11y: jsdom axe + keyboard in Chromium | pass | jsdom: `VideojsVideo.svelte.test.ts` mounts, `load` → `true`, rejection shows our button, `expectNoAxeViolations` passes (custom elements upgrade in jsdom). Chromium: `@axe-core/playwright` WCAG 2.1 A/AA on the loaded player → **0 violations**. Tab walk reaches every control with names: `media-container "Media player"`, `media-play-button "Play"` ×2 (centre + bar), `media-mute-button "Unmute"`, volume and seek slider thumbs, `media-time "0:08, 8 seconds remaining"`, Settings, PiP, fullscreen. Screen-reader and real-iOS passes not possible in this container (D-17). |

## Weight

`yarn workspace @openvaa/frontend build` in both trees; gzip of every client JS/CSS file the voter question route `/(voters)/(located)/questions/[questionId]` loads (route nodes 0, 2, 3, 4, 22 plus `entry/start`, `entry/app` and all their static imports, from `.vite/manifest.json`):

| Tree | Files | Gzip, question route | Gzip, all client assets |
|------|-------|----------------------|-------------------------|
| Phase tree (`1c33f31aa`, native `Video`) | 72 | 560.7 KB | 776.5 KB |
| Spike (`VideojsVideo` in `Layout`, `Video` no longer imported) | 74 | 642.8 KB | 860.1 KB |
| **Difference** | +2 | **+82.1 KB** | +83.6 KB |

The Video.js code lands in one chunk of 87.6 KB gzip loaded by the main layout, so every page with the main layout pays it, not only video questions. The figure is net of the removed `Video.svelte`. It is over the decision rule's 50 KB ceiling (research measured Vidstack at 47.5 KB for comparison).

## Elapsed

About 8½ minutes of host-clock time from install to the last check (15:39:08Z → 15:47:36Z), plus the decision write-up; far inside the 4 h box.
