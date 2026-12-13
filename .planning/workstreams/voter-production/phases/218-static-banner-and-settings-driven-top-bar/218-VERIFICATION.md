---
phase: 218-static-banner-and-settings-driven-top-bar
status: passed
verified: 2026-12-13
head: a91b62b99
---

# Phase 218 Verification

| # | Success criterion | Evidence | Verdict |
|---|---|---|---|
| 1 | Each app shows its own top-bar actions through its layout on one static `Banner`; the header `data-testid` contract holds | `Banner.svelte` imports no context and renders the `actions` snippet (`aeee14f43`; static source test in `Banner.svelte.test.ts`). The three root layouts pass `VoterTopBarActions` / `ContestantTopBarActions` / `AdminTopBarActions`. Test ids are unchanged; perm-header-show-help, perm-show-feedback-survey, voter-journey, contestant-journey, admin-access, perm-question-video and contestant-a11y-scan are green, and so is the full run | PASS |
| 2 | Header background is one base shade by setting, default base-300, rendered through CSS variables with no dark flash; the over-image setting and the `darkMode` branch are gone | `header.background` in the type, defaults, schema (legacy `headerStyle` accepted and discarded) and docs (`890145549`). `Header.svelte` maps the shade to a literal `bg-base-*` class and has no `darkMode` read (`b2ad1581a`). voter-dark-mode is green | PASS |
| 3 | The header never carries an image; the pages that set one show it in their content; the header-image settings are removed | `TopBarSettings.imageSrc` removed; `PosterImage` (`<picture>` with a `prefers-color-scheme` source) is used in the voter front page, the Admin App login and the Contestant App login. The E2E check (`expectIllustrationBelowHeader`) asserts the header paints no image | PASS |

Requirements: BAR-01 (plan 02) and BAR-02 (plan 01) are complete.

Full run: `tests/e2e-runs/218-full`, 1027 / 1027, judged against 217-full plus deltas 0: met. Gates: frontend unit 12256 passed and 33 skipped; svelte-check 0 errors; docs build exit 0; visual check 8/8.
