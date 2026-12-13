# 206-09 visual baselines: re-baseline and verify record

Date: 2026-12-06. Host: the cloud sandbox (linux/amd64, 4 CPUs, Docker 29.9.3).

## Image

`docker pull mcr.microsoft.com/playwright@sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27` through the agent proxy: pulled, digest confirmed. Provenance written by the script in every run: `uname_m=x86_64`, `node_version=v24.20.0`, Ubuntu 24.04.4 LTS, `pwd=/home/user/voting-advice-application` (the identical-path mount); the egress control also records Playwright 1.63.0 and Chromium 153.0.8010.12.

## Sessions

Each session held `flock -o "$HOME/.openvaa-e2e-v2.lock"` throughout and ran: `openvaa-stack-up`, `tests/e2e-runs/206-db-check.sh` (migrations match), `yarn build`, then the host server in the background with its log in the scratchpad,

```sh
PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0
```

waited until port 5173 answered, ran the steps below, and stopped the server's process group on exit. No database reset or seed was run: `data-setup-base` seeds the suite's project inside each run. After the last session `openvaa-stack-up` restored the shared stack (exit 0), and nothing listens on 5173.

### Session 1 (HEAD `3962c8461`, tree clean under `apps packages tests`)

| Run dir | Command | Exit |
|---|---|---|
| `tests/e2e-runs/206-visual-egress` | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/206-visual-egress --block-egress --egress-control-only` | 0: curl exit 7 (connection refused), Chromium `net::ERR_CONNECTION_REFUSED`; both controls failed to connect |
| `tests/e2e-runs/206-visual-rebaseline` | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/206-visual-rebaseline --update-snapshots-all` | 0: 8 passed (1.3 m), workers 1, retries 0, `--update-snapshots=all` in `pw-args.txt`; preflight OK, served project OK `…0000000000e2` |
| `tests/e2e-runs/206-visual-verify` | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/206-visual-verify` | 0: 8 passed (1.3 m), expected 8, unexpected 0, flaky 0, skipped 0 |

### Repair (commit `e9be93f9f`)

The documented host prerequisites were stale under project scoping. Step 2 said `yarn db:reset && yarn db:seed --template e2e/base`, which seeds the default project the suite does not read. Step 3 started the server without `PUBLIC_PROJECT_ID`, so it would serve the root `.env`'s default project `…000000000001`, and the served-application preflight aborts that run. The session above used the scoped form from the start, so no run failed. The one repair the plan allows corrects the script header (steps 2 and 3 plus a line on why the prefix is required), the unreachable-server message, and the spec docblock's same two steps. The diff touches only `tests/scripts/visual-container.sh` and the spec's docblock.

### Session 2 (HEAD `e9be93f9f`, after the repair, following the repaired prerequisites)

| Run dir | Command | Exit |
|---|---|---|
| `tests/e2e-runs/206-visual-verify-2` | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/206-visual-verify-2` | 0: 8 passed (1.4 m), expected 8, unexpected 0 |

## Per-image difference against `9d7bd544a`

HEAD's four baselines were byte-identical to their `9d7bd544a` versions before the run. Compared with Pillow on the host:

| Image | Size old → new | Differing pixels | Diff box | Note |
|---|---|---|---|---|
| `voter-results-desktop.png` | 1280×3684 → 1280×3684 | 16128 (0.34 %) | (363, 711)–(411, 3491) | rewritten |
| `voter-results-mobile.png` | 390×4152 → 390×4152 | 16128 (1.00 %) | (21, 749)–(69, 3926) | rewritten |
| `contestant-preview-desktop.png` | 1280×821 → 1280×821 | 0 | none | re-captured byte-identical |
| `contestant-preview-mobile.png` | 390×924 → 390×924 | 0 | none | re-captured byte-identical |

The 16128 pixels are 7 × 48 × 48: seven result cards' 48 px portraits show a different seeded portrait. The base dataset assigns portraits differently from the `9d7bd544a` capture. Names, layout, sizes and text are unchanged, and the page heights are the same. The old voter baselines would have failed the 200-pixel budget. The two contestant-preview images were rewritten by `--update-snapshots=all` with the same bytes, so git shows no change and the commit carries two PNGs, not four.

## Default run

`npx playwright test -c tests/playwright.config.ts --list | tail -1` without `PLAYWRIGHT_VISUAL`: `Total: 1019 tests in 158 files`, the same before and after. `yarn assert:e2e-coverage-tags`: 1016 tests in the default run. Delta 0.

## The walk's P200-b row

`206-WALK.md` row C.2 lists `tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/{voter-results-desktop,voter-results-mobile,contestant-preview-desktop,contestant-preview-mobile}.png`. The paths and names are unchanged, so the row stands.
