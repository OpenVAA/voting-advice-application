# Phase 222: Device walk of the video player (operator checklist)

**Status: Part A done on 2026-12-17 (run `voiceover-video-20261217-230332`, head `4e5405535f`, 12 passed; findings in `222-WALK.md` § macOS VoiceOver). Part B awaits the operator.**

Two parts, on the operator's Mac and an iPhone, in this order:

- **Part A**, the macOS VoiceOver walk: five automated Guidepup tests (plan 222-13) that drive the real VoiceOver in WebKit. About 10 minutes, hands off.
- **Part B**, the real-iPhone pass: the questions' videos served from the Mac to an iPhone on the same Wi-Fi, walked by hand from the table in § B3. About 30 minutes.

Part A's wrapper starts and stops its own dev server, so finish Part A before starting Part B's server. Every finding of either part becomes a row of `222-WALK.md` (§ macOS VoiceOver or § iPhone).

Every command runs in the `voting-advice-application` checkout on the Mac, from the repository root. Lines ending in `\` are one command: paste the whole block.

## Part 0: Prepare the Mac (both parts)

**0.1** The sibling checkout (`deploy-nuortenvaalikone`) shares the local Supabase stack (`project_id = "openvaa-local"`). If a session there is running, ask it for the stack first.

**0.2** Get the branch head:

```bash
git fetch origin && \
  git switch feat/voter-production-readiness && \
  git pull --ff-only && \
  git log --oneline -1
```

Expected: the last line is the head SHA given with plan 15's request (the commit "docs(222-14): complete ..." or later).

**0.3** Install and build:

```bash
yarn install && yarn build
```

Expected: `yarn install` ends with `Done` and no error lines; `yarn build` ends with a Turborepo summary `Tasks: N successful, N total`.

**0.4** Start the stack (skip if it is already up):

```bash
yarn db:start
```

Expected: the service table (`API URL: http://127.0.0.1:54421`, `Studio URL`, ...), or `supabase start is already running.`

**0.5** The root `.env` must hold the stack's real keys, or the E2E wrapper stops with exit 4. Check that both are present (this prints the names only, never the values):

```bash
grep -oE '^(PUBLIC_SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY)=.' \
  .env | cut -d= -f1
```

Expected: both names, one per line. If one is missing, copy `PUBLISHABLE_KEY` and `SECRET_KEY` from `supabase status -o env` into `.env` under those two names.

## Part A: macOS VoiceOver walk (plan 222-15, Task 1)

**A1. One-off setup, only if VoiceOver was never set up for Guidepup on this Mac.** Open a terminal app that has Full Disk Access (System Settings > Privacy & Security > Full Disk Access), go to the checkout and run:

```bash
yarn test:e2e:voiceover:setup
```

Expected: Guidepup's setup and install steps (accept any macOS permission prompt for the terminal: Accessibility, Automation of VoiceOver), WebKit downloaded by Playwright, then `Starting VoiceOver once to link Guidepup's settings into its preferences…`, VoiceOver speaking briefly, and finally `VoiceOver setup complete. Full Disk Access is no longer needed for the test runs.` If it stops with a symlink and `operation not permitted`, the terminal lacks Full Disk Access: grant it, restart the terminal, run again.

**A2. The walk.** Close other apps that talk, turn off notifications (Focus > Do Not Disturb), then run and leave the Mac alone (VoiceOver takes over the keyboard and the screen; a headed WebKit window opens):

```bash
yarn test:e2e:voiceover:video
```

Expected: the wrapper's preflight lines, then twelve numbered lines `[1/12] ... [12/12]`: `data-setup-base`, the two of `auth-setup`, `voiceover-warmup`, `voiceover-video-setup`, the five `[voiceover-video]` tests below, `voiceover-video-teardown`, `data-teardown-base`. The end reads `12 passed (...)` and `e2e-run.sh: playwright exit 0`, and the stack is restarted (about 30 s). The run directory is `tests/e2e-runs/voiceover-video-<date>-<time>`. The five tests:

1. `VoiceOver speaks each video control with its name and role, and the seek slider with its value`
2. `VoiceOver names the settings dialog and each option group, and focus returns to the settings button when it closes`
3. `VoiceOver does not speak caption text while captions play`
4. `VoiceOver reads the transcript region`
5. `VoiceOver speaks the description of a video without speech`

**A3. Read the result:**

```bash
D=$(ls -d tests/e2e-runs/voiceover-video-* | tail -1) && \
  echo "$D" && cat "$D/wrapper-exit" && \
  tail -3 "$D/stdout.log"
```

Expected: the run directory, `0`, and the `12 passed` line. Any other exit, or a `failed` or `did not run` count, is a result to report, not to re-run away.

**A4. Send back** the run directory name, the head SHA from 0.2, the wrapper exit and each test's pass or fail line. For a failed test, also its spoken log: every test attaches `voiceover-spoken-log.txt`. The simplest is to zip the whole run directory and share the zip:

```bash
D=$(ls -d tests/e2e-runs/voiceover-video-* | tail -1) && \
  zip -qr "$HOME/Desktop/$(basename "$D").zip" "$D" && \
  ls -lh "$HOME/Desktop/$(basename "$D").zip"
```

Expected: one line naming the zip on the Desktop and its size. To read a log yourself: `npx playwright show-report "$D/html"`, open the test, then the `voiceover-spoken-log.txt` attachment.

## Part B: the real-iPhone pass (plan 222-15, Task 2)

The iPhone and the Mac must be on the same Wi-Fi network. The commands below look the Mac's address up themselves. They are written for this checkout's stack slot 1 (`.stack-slot`): the API on port 54421 and the dev server on 5183.

### B1. Setup on the Mac

**B1.1** Part A must be finished (its wrapper has exited) and the stack up (0.4).

**B1.2** Find the Mac's LAN address; the phone's address in B1.7 uses it:

```bash
ipconfig getifaddr en0
```

Expected: one address such as `192.168.1.23`. Nothing printed means Wi-Fi is not `en0`; try `ipconfig getifaddr en1`.

**B1.3** Check that the Supabase API answers on that address:

```bash
MAC_IP=$(ipconfig getifaddr en0) && \
  curl -s -o /dev/null -w '%{http_code}\n' \
  "http://$MAC_IP:54421/rest/v1/"
```

Expected: `401` or `200`. If it prints `000` (no answer), the stack listens on loopback only. Then open a tunnel in a second terminal and keep it open:

```bash
cloudflared tunnel --url http://localhost:54421
```

Expected: a box with a `https://<words>.trycloudflare.com` address. Use that address in place of `http://$MAC_IP:54421` in B1.6. (`cloudflared` comes from `brew install cloudflared`.)

**B1.4** Seed the video dataset into the E2E project. This script creates the project when a fresh stack lacks it (`yarn db:seed` never creates a project), clears earlier test rows and replaces the project's settings with the dataset's own:

```bash
scripts/stack-slot.sh exec \
  yarn tsx tests/scripts/device-walk-seed.ts
```

Expected: `device-walk-seed: seeded perm-question-video into project 00000000-0000-0000-0000-0000000000e2` and exit 0. It may first print a warning that the project holds rows this run does not own; that is harmless here.

**B1.5** Copy the video files into the frontend's static folder (gitignored):

```bash
bash tests/scripts/device-walk-media.sh
```

Expected: `device-walk-media: copied 20 files into apps/frontend/static/e2e-placeholder`.

**B1.6** Start the dev server so the phone can reach it (with the tunnel of B1.3, the `PUBLIC_SUPABASE_URL` is the tunnel's `https://` address). `PUBLIC_SUPABASE_URL` is the only Supabase address the browser uses (`apps/frontend/src/env.ts`). The command starts Vite itself, because the `dev` script would set that address back to the slot's `127.0.0.1`:

```bash
MAC_IP=$(ipconfig getifaddr en0) && \
  P=00000000-0000-0000-0000-0000000000e2 && \
  scripts/stack-slot.sh exec env \
  PUBLIC_PROJECT_ID=$P \
  PUBLIC_SUPABASE_URL="http://$MAC_IP:54421" \
  ORIGIN="http://$MAC_IP:5183" \
  yarn workspace @openvaa/frontend \
  exec vite dev --host 0.0.0.0 --port 5183
```

Expected: Vite's banner with `Local: http://localhost:5183/` and `Network: http://<the address of B1.2>:5183/`. If macOS asks whether `node` may accept incoming connections, choose Allow. Leave it running; `Port 5183 is already in use` means Part A's server or another one is still running.

**B1.7** First-page check on the iPhone: in Safari open `http://<the address of B1.2>:5183/en`, press the start button and continue until a question appears (answer a data-consent prompt either way if one opens). Expected: the first question, `[QU1-VIDEO] Opinion 1 — has video.`, with the video player open above it. That proves the phone reaches both the frontend and Supabase. If the questions do not load, recheck B1.3 and the `PUBLIC_SUPABASE_URL` of B1.6.

### B2. The videos of the dataset

- **q1**, `[QU1-VIDEO]`, first question of the first category: an 8-second 16:9 test pattern with no sound, captions per language: English (`First English caption` at the bottom; at the top, a cue whose `<img …><script>…` markup must show as plain text, followed by `Hostile cue`) and Finnish (`Ensimmäinen suomenkielinen tekstitys` at the bottom, with italic, bold and underline; `Ylätekstitys` at the top). Swedish has no file, so `/sv` shows the English captions.
- **q3**, `[QU3-VIDEO]`, third question of the first category: the same 8-second clip behind a waiting loop under a large Play video button, then the main video with one caption, `Fixture caption`, for the first 1.5 s.
- **q5**, `[QU5-VIDEO]`, in the third category (Next through q2, q3, the second category's intro, q4 and the third category's intro): no speech, no caption button, the description `[VIDEO-q5] A silent clip of moving shapes, with no speech or sound.`

### B3. The checklist

iOS VoiceOver: Settings > Accessibility > VoiceOver (or triple-click the side button if the Accessibility Shortcut is set). Swipe right or left to move, double-tap to activate, swipe up or down on a slider to change it. Write in Result "as expected" or what happened instead.

| # | Where | Do | Expected | Result |
| --- | --- | --- | --- | --- |
| 1 | `/en`, q1 | VoiceOver on. Swipe right through the player from the video to the last control | Each control is spoken with its name and "button": Show subtitles or Hide subtitles, Video settings, Jump back, Play or Pause, Jump forward, Mute or Unmute, Full screen; then the slider "Video progress", spoken with its value such as "0:03 of 0:08". Nothing is skipped, nothing is spoken twice, no unnamed button. | |
| 2 | `/en`, q1 | Focus the progress slider, swipe up twice, then down once | Each swipe moves the video and VoiceOver speaks the new value ("… of 0:08"); the picture follows. | |
| 3 | `/en`, q1 | Double-tap Video settings, then swipe through the dialog | VoiceOver speaks "Video settings" and "dialog". Four groups, each named: Caption size, Caption colour, Caption background, Playback speed; each option is a radio button with its state. Closing the dialog (its close button, or a two-finger scrub) puts VoiceOver back on the Video settings button. | |
| 4 | `/en`, q1, playing | Let the video play with captions on and VoiceOver on; swipe around the player | VoiceOver never reads the drawn caption text ("First English caption", "Hostile cue") on its own or when swiping over the picture. | |
| 5 | `/en`, q1 | Double-tap Show video as text in the top bar, then swipe through | The text view replaces the video: a region "Text" with the caption words ("First English caption", the hostile cue as plain text) readable line by line. Show video returns to the player. | |
| 6 | `/fi`, q1 | VoiceOver off. Play, then tap Full screen | iOS's own full-screen player opens and shows the Finnish captions ("Ensimmäinen suomenkielinen tekstitys"), drawn by iOS. Close it (Done or swipe down): the page is back, the app's captions show again, nothing is drawn twice. | |
| 7 | `/sv`, q1 | Play, then tap Full screen | iOS's full-screen player shows the English captions ("First English caption"), the default language's file, since Swedish has none. Close it: back to the page as in row 6. | |
| 8 | `/en`, q3 | Settings > Battery > Low Power Mode on. Reload, walk to q3 | The waiting loop does not play; its poster shows with the large Play video button. Tapping it starts the main video with sound and its caption. Then q1: the poster and play button show and one tap plays. Turn Low Power Mode off afterwards. | |
| 9 | `/en`, q1 | Settings > Accessibility > Display & Text Size > Increase Contrast on. In the player's settings choose Caption background: None, outlined text | The captions keep a solid background while Increase Contrast is on, whatever the background chosen. Turn Increase Contrast off: the outlined text without a background shows. Leave the background at Solid afterwards. | |
| 10 | `/en`, q1 | Safari's aA button in the address bar: zoom to 200 % | The captions are twice as large as at 100 % and stay inside the picture; the controls row still fits the screen width. Back to 100 % afterwards. | |
| 11 | `/en`, q1 | In Video settings choose Caption size 200 %, Caption colour Yellow on black, Caption background Semi-transparent, Playback speed 1.5. Close, play, then reload the page and walk back to q1 | Each choice redraws the captions at once (the sample in the dialog too); the video plays faster and the captions stay in time. After the reload all four choices are still selected and applied. | |
| 12 | `/en`, q1, captions on | Tap the left third, the middle and the right third of the picture | Left: jumps back; middle: play or pause; right: jumps forward. The captions stay visible throughout and the taps are not blocked by them. | |
| 13 | `/en`, q5 | VoiceOver on. Swipe to the video | VoiceOver speaks the description "[VIDEO-q5] A silent clip of moving shapes, with no speech or sound." There is no Show subtitles button. Video settings offers only the playback speed. Show video as text shows the same description. | |
| 14 | any | Note the iPhone model and the iOS version (Settings > General > About) | Written here: model, iOS version. | |

Every Result that is not as expected becomes a row in `222-WALK.md` § iPhone.

### B4. End of the walk

**B4.1** Stop the dev server: Control-C in its terminal. Expected: the prompt returns. Stop the tunnel of B1.3 the same way if one was opened.

**B4.2** Remove the video files:

```bash
bash tests/scripts/device-walk-media.sh --clean
```

Expected: `device-walk-media: removed apps/frontend/static/e2e-placeholder`.

**B4.3** Remove the dataset:

```bash
scripts/stack-slot.sh exec \
  yarn tsx tests/scripts/device-walk-seed.ts \
  --teardown
```

Expected: `device-walk-seed: removed the e2e-perm-qvid- rows from project 00000000-0000-0000-0000-0000000000e2`.

**B4.4** Check that nothing is left in the tree:

```bash
git status --short
```

Expected: nothing printed (the zip of A4 is on the Desktop, outside the checkout).

**B4.5** Send back the Result of every row of § B3, the iPhone model and the iOS version, and whatever Part A's A4 asks for.
