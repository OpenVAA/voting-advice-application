---
phase: 339-bookmarks-and-comparison-as-one-page
status: passed
---

# Phase 339: Bookmarks and comparison as one page

- **Full E2E run:** 1,476 of 1,476 passed on 2026-12-30 (1.8 h, 3 workers, no traces), on the finished app; only `.planning/` changed after it. It also covers the app changes made after phase 338's run.
- **Other gates:** `svelte-check`, `lint:check` and the unit tests pass.
- **Looked at in Chromium:** 1440, 900 and 390 px, light, and 1440 px dark; candidates and parties; one and no entity compared.

## After this run

- `akita-ship-wip` at `e17a20d3b` (CI fixes and new results baselines) is merged in.
- The visual project, which the full run leaves out, found an empty column beside the score on cards without a bookmark button. It is gone, and three baselines are renewed in the pinned container; the visual run then passes.
- On the merged tree `lint:check`, `svelte-check`, the unit tests and `perm-org-matching` (26) pass. The full run was not repeated.

## The night of 30 December

- "Don't save" is remembered in the browser, so new tabs do not ask again (R26 to R29 in `REQUIREMENTS.md` list what was added since the plan).
- New browser tests: `perm-voter-tools` and `voter-journey` cover bookmarks, the comparison and the choice to save; `perm-project-limits` and extended admin, contestant, access and support specs cover features merged into `akita-ship-wip` without one.
- Full run `voter-compare-full-1`: 1,459 passed, 1 failed, 36 did not run. The failure was in the new visits test, which counted on no other dataset's elections being in the project. Fixed in the test.
- Full run `voter-compare-full-2`, on `4feab7dfde`: 1,496 passed, none failed or left out, stack restored.
- `lint:check`, `svelte-check` and the unit tests pass. The unit tests need an English locale on the operator's Mac: one frontend test fails with its Finnish decimal comma. They ran before the last edit of `perm-project-limits.spec.ts`, which was checked by prettier, eslint and the tests' typecheck.
- The visual run did not start (`docker run` exit 125: the local image is arm64, the script asks for amd64). A cloud session had renewed the baselines on `1eea62d272` the same evening, with the visual project passing; its commits are merged in. On the merged tree, `b759eaa41`, the visual project passes (8 of 8), in the cloud session.

Left without a browser test: connected programs, the administrator's own second-factor page, mass mail while suspended, partner logos on a closed project (pgTAP covers it), reopened and spam tickets, `hideElectionSymbol`, list filters, the official list by bank identifier, deleting a mail draft.

## 31 December

- R30 is built. `perm-org-matching` (32) passes, and so do the unit tests, `svelte-check` and `lint:check`. Tried in Chromium with 3, 15 and 40 bookmarks: the email holds the first 25 of 40. The links to the entities, which it had at first, are gone (operator, same day). The match scores in the text were chosen without asking.

## The review of the pull request, 31 December

- `openvaa-review` on PR 1041 gave 76 findings; the operator: "Fix all and use open circles for the choices, remove the average", with the ordering functions in a reusable place, perhaps the matching package. All are fixed, and so are the 6 new ones of the second pass over the fixed code.
- `@openvaa/matching` has `orderByDifference` (how much the entities differ) and `orderByDistance` (how far they are from the voter); `orderQuestions.ts` only picks between them. The other two orders, by category and by importance, stay in the app.
- A choice that can be picked and is not is an open circle everywhere. The average of a party's candidates (the label form of `Answerer`) is gone.

## Not tried

Safari, Firefox, a screen reader, right-to-left text.
