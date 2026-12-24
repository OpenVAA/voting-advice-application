# Walk on an iPhone and a Mac

For Kalle. These are the checks only a person can make: how the voter app looks, feels and sounds in Safari, with VoiceOver. Allow about an hour and a half.

Tick a row when you see what it says. If you see something else, write it in the last column in your own words; you need not find out why. Rows you skip stay unticked.

**Result: CLOSE-02: walk finished.** Kalle's word, 2026-12-23: "Walk is finished".

The notes in the tables were filled in afterwards, from the report of the Claude session that ran the walk with Kalle on the Mac. "Kalle" means that report says Kalle did the row. What nobody checked by hand is listed in section 8.

## 1. Prepare the Mac

Run everything in Terminal, in the `voting-advice-application` folder. Docker must be running. Each block is one paste.

**1.1 Get the code.** The last command ends with "14 successful, 14 total".

```bash
git fetch origin && git switch feat/voter-production-readiness && git pull --ff-only
yarn install && yarn build
```

**1.2 Check that this folder has a database of its own.**

```bash
yarn stack:slot show
```

- It prints a list that begins with `OPENVAA_STACK_SLOT=`: good, go to 1.3.
- It says "no slot": run the next line, with another number from 1 to 9 if one of your other folders uses 5. Do not skip this. Without it, step 1.3 deletes the data of your other folders too.

```bash
yarn stack:slot set 5
```

**1.3 Start the database and empty it.** This deletes everything in this folder's local database, which is too old for the new pages. It ends with "Reset local database."

```bash
yarn db:start && yarn db:reset
```

**1.4 Check the two keys.** This prints two names and no values.

```bash
grep -oE '^(PUBLIC_SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY)=[^<]' .env | cut -d= -f1
```

If a name is missing, run `yarn db:status` and copy its `PUBLISHABLE_KEY` and `SECRET_KEY` into `.env`, after those two names.

**1.5 Copy the test videos.** It says "copied 21 files".

```bash
bash tests/scripts/device-walk-media.sh
```

**1.6 Make a short command for the test data.** Keep this window open; call it window A. Every "Data" cell below is typed here. It ends with "Open:" and an address.

```bash
seed() { scripts/stack-slot.sh exec yarn tsx tests/scripts/device-walk-seed.ts "$1"; }
seed front
```

## 2. VoiceOver in short

| | iPhone | Mac |
| --- | --- | --- |
| On and off | Say to Siri "Turn on VoiceOver", "Turn off VoiceOver" | Command-F5 |
| Next, previous | Swipe right, swipe left | Control-Option-Right, Control-Option-Left |
| Press | Double-tap | Control-Option-Space |
| Move a slider | Swipe up or down | |

Text in square brackets, such as `[CA1A]`, is test data. So are the striped test video and its odd top caption that looks like code.

## 3. iPhone (iOS Safari)

The iPhone and the Mac must be on the same private Wi-Fi. Open a second Terminal window in the same folder, window B, and start the app:

```bash
scripts/stack-slot.sh exec bash -c '
  MAC=$(ipconfig getifaddr en0) || { echo "No Wi-Fi address found"; exit 1; }
  WEB=$((5173 + 10 * ${OPENVAA_STACK_SLOT:-0}))
  API=${SUPABASE_API_PORT:-54321}
  echo "Open on the iPhone: http://$MAC:$WEB"
  PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 \
  PUBLIC_SUPABASE_URL="http://$MAC:$API" ORIGIN="http://$MAC:$WEB" \
  yarn workspace @openvaa/frontend \
    exec vite dev --host --port "$WEB" --clearScreen false'
```

It prints the address to open on the iPhone; add the path from the "Open" column. If macOS asks about incoming connections, choose Allow. **If the iPhone does not show the page, or shows no questions, stop here and tell us.**

Use a new private tab each time "Data" changes. An empty "Data" or "Open" cell means: go on from the row above. **Do not judge Share on the iPhone:** Safari blocks it on this kind of address.

| No. | Data | Open | Do | Expect | OK | What happened |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | `seed front` | `/en` | Scroll from top to bottom | Picture, title, button, three numbered steps, two small partner logos. Nothing cut off or overlapping | [x] | Kalle |
| P2 | | | Turn on Dark Mode in Settings, come back | Dark page, all text easy to read. One partner logo has a white box; that is the test picture. Turn Dark Mode off | [x] | Kalle |
| P3 | `seed pages` | `/en/about` | Look at the top | The whole picture above the title | [x] | Kalle |
| P4 | | `/en/questions` | Answer both questions | The results open with a video on top, playing, with captions "Cue 1", "Cue 2" and so on | [x] | Kalle |
| P5 | | | Press play if it has stopped, then tap Parties and Candidates | The video plays on without starting over | [x] | Kalle |
| P6 | | | Tap the camera icon at the top, then tap it again | The video gives way to "This is the text version of the page video.", then comes back | [x] | Kalle |
| P7 | `seed video` | `/en/questions` | Tap Continue, look at the video's buttons | Each icon sits in the middle of its round button | [x] | Kalle |
| P8 | | | Tap the cogwheel, drag Caption size to 200%, close | Captions twice as big, and no button hidden by them. The two captions may touch: see question 8 under Decide | [x] | Kalle |
| P9 | | | Cogwheel again, drag Playback speed to 2×, close, play | The slider follows your finger in steps, and the video runs faster | [x] | Kalle |
| P10 | | | VoiceOver on. Cogwheel, go to each slider, swipe down once | You hear the slider's name and its new value | [x] | Kalle |
| P11 | | | Close the settings | VoiceOver is back on the Video settings button. VoiceOver off | [x] | Kalle |
| P12 | `seed question` | `/en/questions` | VoiceOver on. Swipe through the five answers | Each is spoken with its text and as a radio button | [x] | Kalle |
| P13 | | | Double-tap Fully agree | You hear that it is selected, and the page stays on this question | [ ] | Kalle: defect, the VoiceOver double-tap did not save the answer. Fixed in 7d8f19d680. No recheck on the phone is reported |
| P14 | | | Swipe back to 2× and double-tap | You hear "Importance", "2×", and that the question counts 2 times as much. VoiceOver off | [x] | Kalle |
| P15 | | | Go to the next question, answer it, tap Results, open the first candidate, tap Opinions | "Your importance: 2×" stands under the first question and not under the second | [x] | Kalle |
| P16 | `seed ranking` | `/en/questions` | VoiceOver on. Choose Fully agree, then Next question | The new question is spoken. The list of top matches above it opens without being read out by itself | [x] | Kalle: defect, the new question was not spoken. Fixed in ac279560c8, then confirmed by Kalle |
| P17 | | | Swipe left from the question | You reach the two candidates, each with place, name and match percentage | [x] | Kalle |
| P18 | | | Double-tap the first candidate, then close | The candidate's page is spoken. After closing you are back on the same candidate in the list. VoiceOver off | [x] | Kalle |
| P19 | | | Choose Fully agree, Next question, Fully disagree | The two candidates glide past each other and change places | [x] | Kalle |
| P20 | | | Turn on Settings > Accessibility > Motion > Reduce Motion, come back, choose Fully agree | They change places at once, without gliding. Turn Reduce Motion off | [x] | Kalle |
| P21 | `seed elections` | `/en/elections` | VoiceOver on. Untick Election 3, continue, answer the question, read the results from the top | After the introduction you hear "Election 1" and "About election 1.", and no menu for choosing an election. VoiceOver off | [x] | Kalle |
| P22 | | | Settings > General > About | Write the iPhone model and iOS version here | [x] | iPhone 15 Pro, iOS 27.2.1 |

Press Control-C in window B when done.

## 4. Mac (Safari)

Start the app in window B. It prints a `Local:` address that begins with `http://localhost:`; add the path.

```bash
scripts/stack-slot.sh exec bash -c '
  WEB=$((5173 + 10 * ${OPENVAA_STACK_SLOT:-0}))
  PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 \
  yarn workspace @openvaa/frontend \
    exec vite dev --port "$WEB"'
```

| No. | Data | Open | Do | Expect | OK | What happened |
| --- | --- | --- | --- | --- | --- | --- |
| M1 | `seed front` | `/en` | Look at the page in a wide window | As P1, well placed on a wide screen | [x] | Kalle |
| M2 | | | Press Share (top right), choose Copy or Notes | The share menu opens and closes, and no message follows. If there is no menu, "Link copied" shows under the button for about four seconds; then skip M3 | [x] | Kalle: no "Link copied" after Copy in the share menu, as designed |
| M3 | | | Copy any word, press Share, then Escape. Paste somewhere | The menu closes with no message, and the paste gives your word, not the link | [x] | Kalle |
| M4 | `seed question` | `/en/questions` | VoiceOver on. Move through Importance and the answers | You hear "Importance" and its three choices, then each answer as a radio button | [x] | Kalle |
| M5 | | | Choose an answer, then press the Right or Left arrow key | The next answer is chosen and spoken, and the page stays | [x] | Kalle |
| M6 | `seed ranking` | `/en/questions` | Choose Fully agree, then Next question | The new question is spoken, not the list above it | [x] | Kalle |
| M7 | | | Move back to the first candidate, press it, then Escape | The candidate's page is spoken; afterwards you are back on that candidate | [x] | Kalle |
| M8 | `seed elections` | `/en/elections` | Move to Election 2 | You hear that it is dimmed, and "No candidates yet" | [x] | Kalle |
| M9 | `seed constituency` | `/en/constituencies` | Choose Region A | A note that only a few candidates are standing in Region A is spoken by itself, once | [x] | Kalle |
| M10 | `seed research` | `/en?testCondition=B&trackingId=walk_1` | If asked about usage data, decline. Then open `/en/privacy` in the same tab and read Analytics | You hear that the visit is part of a study, and that this tab holds a research identifier. VoiceOver off | [x] | Kalle |
| M11 | | `/en` | Same tab: open it, then reload twice | Just after the page appears, three numbered steps are added once and stay. Is that jump acceptable? | [x] | Kalle: "acceptable" |

Now the Admin App. Press Control-C in window B. Then load the demo data in window A, which also makes a small file on your Desktop:

```bash
yarn db:seed:default
node -e '
const labels = ["Not at all", "Disagree", "Neutral", "Agree", "Strongly agree"];
const choices = labels.map((en, i) =>
  ({ id: String(i + 1), label: { en }, normalizableValue: i + 1 }));
console.log(JSON.stringify({ format: "openvaa-questions", version: 1,
  question_categories: [], questions: [{ external_id: "seed_q_000", choices }] }));
' > "$HOME/Desktop/walk-import.json"
```

Start the app again in window B:

```bash
scripts/stack-slot.sh exec bash -c '
  WEB=$((5173 + 10 * ${OPENVAA_STACK_SLOT:-0}))
  PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001 \
  yarn workspace @openvaa/frontend \
    exec vite dev --port "$WEB"'
```

Sign in with the test admin's address and password from `apps/supabase/supabase/seed.sql` (under "Test admin user").

| No. | Open | Do | Expect | OK | What happened |
| --- | --- | --- | --- | --- | --- |
| M12 | `/en/admin/branding` | Type `#7a1f5c` as Primary colour, press Save colours | "The colours were saved", and buttons turn purple | [x] | Run by the other session in WebKit, not by hand in Safari |
| M13 | | Under Content pages, add any photo as the About page hero and save it | Easy to find and understand, and `/en/about` then shows your photo | [x] | Run by the other session in WebKit. It worked, but the save message was out of view. Fixed in bb7dfb4a50 |
| M14 | `/en/admin/questions` | Press Import questions, choose `walk-import.json` from the Desktop, press Check file | A red heading "Needs confirmation (1)" with a warning sign. All buttons look alike in style and are purple | [x] | Run by the other session in WebKit, not by hand in Safari |
| M15 | | Press Cancel, look over the page | Buttons, menus and table look like one set, in the purple you chose | [x] | Run by the other session in WebKit. Kalle on the screenshots: "okay for now" |

## 5. Decide

Questions of taste, not faults to find. Write your choice after each.

1. **Settled on 2026-12-23: (c).** A scale of more than five answers is a vertical list on phones, each answer with its full text; wider screens keep the row. To see it: `seed question`, the second question.
2. **The explanation of an importance choice covers the word "Importance"** while it shows. See it at P14: tap 2×. Choose: (a) leave it; (b) show it below the choices; (c) a fixed line of text instead. Your choice: (a), leave it.
3. **Tight spacing.** The steps stand close above the links on the front page (P1). The warning about few candidates stands close under the tabs: `seed constituency`, `/en/constituencies`, choose Region A, answer to the results. Choose: (a) leave it; (b) add space in both. Your choice: (b), add space in both. Built in 4834f7e825.
4. **Ranking on phones:** the arrows stand on a second line under each ranked option, which makes the list taller. See it on the second question of `seed constituency`. Choose: (a) leave it; (b) smaller arrows on the same line. Your choice: neither as written: everything on one line, vertically centred, and the text may wrap. Built in 4834f7e825.
5. **"Search by name" loses its last letter** beside Filter, on 320-point screens only. Choose: (a) leave it; (b) a shorter text, "Search". Your choice: (b), "Search". Built in 4834f7e825.
6. **The frame around a page title** has a small bump in its upper edge. It shows when you move between pages, for example on `/en/about`. Choose: (a) leave it; (b) a plain rectangle; (c) no frame. Your choice: (a), leave it.
7. **The top matches stand above the question,** so VoiceOver and keyboard users start below them and must go back (P17). Choose: (a) leave it, the question comes first; (b) move the list below the answers. Your choice: (a), leave it.
8. **Two captions at once can touch at 200%** on a phone, as in P8. You asked about this in the December 18 walk and were told it follows from where the video's author placed them; nothing was changed. Real videos seldom show two at once. Choose: (a) leave it; (b) let the upper caption shrink when they would touch. Your choice: (a), leave it.
## 6. Finish

Press Control-C in window B. Then, in window A:

```bash
bash tests/scripts/device-walk-media.sh --clean
seed --teardown
rm -f "$HOME/Desktop/walk-import.json"
git status --short
```

The last command prints only this file, with your notes. The demo data and the purple stay in this folder's database until you run `yarn db:reset`.

## 7. Not in this walk

- **Not covered:** Android with TalkBack, screen readers on Windows, and a native speaker's review of the translations.
- **After deployment:** the share menu on an iPhone, videos and captions loading from the hosted storage, and link previews in social networks.

## 8. Not checked by hand

- P13 on the phone after its fix.
- M12 to M15 in Safari itself.
- The ranking rows with VoiceOver, since they became one line.
- The vertical list of seven answers on the phone: the report does not mention it.
- The questions table in Safari after a1b2a352be, which stops "Visible to voters" breaking inside a word.

The automated scans judge the contrast of button and select labels since c6b67618fd. What they still leave undecided is counted in `229-12-CONTRAST.md`.
