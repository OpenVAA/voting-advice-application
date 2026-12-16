# Phase 222: App-Rendered Captions - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning
**Source:** discussion with Kalle in the project thread (2026-12-16)

<domain>
## Phase Boundary

The player draws captions itself from VTT or SRT files, one per locale, in the file's own language, never injecting cue HTML (VIDEO-06). A viewer sets caption size, colour and background, and playback speed, from one settings button; the choice persists; in iOS native fullscreen the native track shows (VIDEO-07). The video and captions are walked by keyboard, VoiceOver on macOS and iOS, and touch, and every finding is fixed (VIDEO-08). Carried from 221-AUDIT: A20, A21, A22, A23, A24, A29, and A14's seekable slider.

Not in this phase: a viewer-facing caption language picker, the Admin App video editor, the #726 playlist.
</domain>

<decisions>
## Implementation Decisions

### Data model (VIDEO-06, A21, A23)
- **D-01:** `captions` becomes a locale map (`{ fi: url, en: url, … }`) on one video. A whole video per locale stays possible through the existing localized fields. `translateVideoContent` is wired so routes get the current locale's content (or removed in favour of the path that does).
- **D-02:** When the current locale has no caption file, fall back to the project's default locale's file, and mark the caption layer and native track with that file's language (`lang`/`srclang` from the file's locale, never the UI's).
- **D-03 (Kalle):** Caption-less videos are allowed, but only with an explicit flag. Proposed name `noSpeech: true` (final name the planner's call, documented): the video has no speech or meaningful audio, so captions are not required. Such a video must carry a localized `description` (its text alternative, WCAG 1.2.1 video-only), used as the video's accessible description; no caption button and no caption-derived transcript. A purely decorative clip (the waiting loop) stays `aria-hidden` as in 221 D-05 and needs no description. Without the flag, a missing caption file in every locale is refused on write/seed as today.

### Caption language
- **D-04:** Captions follow the UI locale only; no language picker in the player.

### Settings button (VIDEO-07)
- **D-05:** One settings button in the video controls opens a small panel with:
  - caption size, 4 steps in `em` (scales with zoom, 1.4.4/1.4.10);
  - colour presets: white, yellow, black text, each with a background that always passes contrast;
  - background: solid, semi-transparent, none (none adds a text outline);
  - **(Kalle)** playback speed with YouTube's picks: 0.25, 0.5, 0.75, Normal (1), 1.25, 1.5, 1.75, 2. Captions and the native track follow `currentTime`, so they stay in sync at every speed; a test pins that.
- **D-06:** Saved on the device (localStorage) and applied to every video. Respect `prefers-contrast`.
- **D-07:** In iOS native fullscreen (`webkitbeginfullscreen`) the native track is switched to `showing`, and back to `hidden` on end; the app layer hides meanwhile.

### Rendering (VIDEO-06)
- **D-08:** The caption layer is `aria-hidden="true"`, never live. The transcript stays the screen-reader path.
- **D-09:** Supported markup: `<i>`, `<b>`, `<u>` mapped to elements built by the app; voice tags shown as plain text; line breaks kept. Placement honours only top or bottom (`line`); finer positioning ignored. Cue text is never inserted as HTML. The transcript is built from the same parsed cues (closes A28's reliance on `sanitizeHtml`).

### Parsing (A22)
- **D-10:** Own parser, no library, for VTT and SRT, detected by content not by extension. The same cues feed the app layer, the native track (as a generated VTT blob) and the transcript.
- **D-11 (Kalle):** Lenient, "less prissy than the built-in ones": accept `,` or `.` before milliseconds, missing hours, 1–3 digit fractions, stray spaces, BOM, CRLF/CR, missing or extra blank lines and missing cue numbers; skip a broken cue rather than the whole file; sort cues by start. Unit tests with a malformed-file corpus.

### The walk (VIDEO-08, A14)
- **D-12:** macOS VoiceOver walk automated with Guidepup on Kalle's Mac (like the ranking walk in the `voiceover` project). Keyboard and touch covered by Playwright specs. Kalle does one short real-iPhone pass (VoiceOver, native fullscreen captions, Low Power Mode, carried from 221 D-14) from a checklist the phase writes. Every finding is fixed.
- **D-13:** The progress bar becomes a seekable slider (A14 remainder), keyboard operable.

### Content duty (A24)
- **D-14:** WCAG 1.2.5 audio-description duty documented in the docs only; Admin copy follows with the Admin App video editor.

### Decisions after research (2026-12-16, recommendations sent to Kalle; revisit if he objects)
- **D-15:** A fullscreen button joins the controls. On iPhone it sets the native track to `showing` and then calls `webkitEnterFullscreen()` (order matters, WebKit bug 258116); elsewhere it uses the Fullscreen API on the player box with the app captions.
- **D-16:** Voice tags: the cue text is shown without the speaker name (as browsers do).
- **D-17:** A legacy `captions: string` is accepted and read as the project default locale's file.
- **D-18:** For a `noSpeech` video the transcript toggle shows the author transcript when given, else the description.
- **D-19:** The VoiceOver harness (PR #946, closed unmerged) is ported into this branch, with its own env-gated data setup rather than the perm chain. Each `@guidepup/*` devDependency install waits for Kalle's go-ahead (checkpoint).
- **D-20:** The caption style and speed stay out of analytics (they could hint at a disability). The new localStorage key goes on the privacy allowlist in the same change, and `voter-prefs-tracking` joins the targeted runs.

### Claude's Discretion
- Component split (e.g. `VideoCaptions.svelte`, `VideoSettings.svelte`, parser module), the panel's widget (popover vs dialog), preset colour values, the storage key and schema of the saved preferences, the final name of the D-03 flag.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/voter-production/REQUIREMENTS.md` (VIDEO-06..08)
- `.planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md` (§ Carried to Phase 222, § Library decision, A14/A20-A24/A28/A29)
- `.planning/workstreams/voter-production/research/PITFALLS.md` Pitfall 6 (app-rendered captions)
- `.planning/workstreams/voter-production/research/ARCHITECTURE.md` (§ Video, app-rendered captions)
- `.planning/workstreams/voter-production/research/FEATURES.md` D7 (SRT intro video)
- `apps/frontend/src/lib/components/video/` (Video.svelte, VideoControls, videoCues.ts, component-stores.svelte.ts)
- `packages/app-shared/src/data/customData.type.ts` (`VideoContent`), `apps/frontend/src/lib/api/utils/translateVideoContent.ts`
- Memory: VoiceOver automation (Guidepup setup on Kalle's Mac, `feat/voiceover-tests`)
</canonical_refs>
