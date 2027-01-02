# Phase 345: Verification

**Status:** passed, 2027-01-01.

## What was checked

| Requirement | Evidence |
| --- | --- |
| OPIN-01 to OPIN-03 | 37 unit tests of `EntityDetails`; a new case in `perm-voter-tools.spec.ts`; the project's three specs in Chromium |
| BROW-01 | In the pinned container, on Linux's WebKit and Firefox: `voter-journey`, `-mobile`, `voter-dark-mode` and `voter-results-redraw` 12 of 12 in each; `perm-org-matching`, `perm-results-preview` and `perm-voter-tools` 34 to 36 tests in each |
| BROW-02 | Opt-in projects `perm-org-matching-webkit` and `perm-org-matching-firefox`, and the CI job `e2e-other-browsers`, which runs the question video's WebKit project too |
| SR-01 | `voter-tools.voiceover.spec.ts`, three walks. A dry run in WebKit, with the keyboard and the accessible names in the place of VoiceOver, passed 3 of 3: the walk's steps and the focus are right. Two runs with VoiceOver, 2026-12-31 and 2027-01-01 (macOS 27.3.1): bookmarks and comparison passed in both; the two walks with a search stopped at the message of an empty search, which was never heard. Probes on the same Mac found why. VoiceOver receives no live-region announcement at all from Playwright's WebKit 26.6, not even one from a plain button. In Safari it speaks them, assertive and polite, except one written 1 s after the last key, when it reads the typed word; written after 2 s it is spoken, also in a dialog. `TextEntityFilter` therefore waits 2 s, and the walk checks the live region's text on the page. Third run, 2027-01-01, on `86ac5d598`: the opinions of a candidate passed, with the order, the pin, the question and its choices spoken by name and value, and so did bookmarks and comparison. The answers beside the results failed before VoiceOver was used: the front pages did not open within the walk's waits, on a Mac with a load of 55 to 68 from other work (10 to 22 in the earlier runs). Run again on `21058ff16` at a load of 18, it passed. The ranking walk (`yarn test:e2e:voiceover`) listens for announcements too, and is expected to fail on macOS 27 for the same reason; not run there |
| SR-02 | The walks found one defect, the unheard message of a search; fixed in `3d11c46db` and `ac5d56ec8` |

## What was found

- **A defect, fixed.** Firefox split the label "disagree" into "dis-agree" at 320 px. The `hyphens-label` utility breaks a label's word only with four letters on either side, in every browser.
- **A menu cut off, fixed.** The new order menu hung past the right edge of the drawer, seen in the screenshots. `Menu` gained `align="end"`, and the test checks that the menu is whole.
- **An assumption of a test, fixed.** The clipboard test asked for Chromium's permissions, which the other two do not know.

## After the review of PR #1045

The operator chose to fix all 27 findings. What changed beyond wording and reuse:

- **One list of the voter's data in the browser**, on the operator's word: `VOTER_DATA` in `apps/frontend/src/lib/privacy/` names each item, where it is kept and what clears it. Clearing the data now also resets the filters of the results and the order picked for the opinions.
- The search and the order menu are scanned by axe, in both themes.
- A test of the run's posture, red on the base already, reads the worker count from the configuration itself.

## Not proven

- The message of a search, heard in the app itself: it was heard in Safari on a small page with the same live region and delay, and the walk checks its text in the app.
- Safari itself, and any phone: Linux's WebKit is Safari's engine, not Safari.
- NVDA and JAWS.
