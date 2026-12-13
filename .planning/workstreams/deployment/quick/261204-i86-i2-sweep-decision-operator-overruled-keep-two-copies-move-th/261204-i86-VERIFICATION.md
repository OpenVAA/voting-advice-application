---
phase: quick-261204-i86
verified: 2026-12-04T00:00:00Z
status: passed
score: 7/7 must-haves verified
behavior_unverified: 0
---

# Quick 261204-i86 Verification Report

**Goal:** Move the Yarn steps `deploy.yml` repeats in `checks` and `deploy` into one local composite action used by both jobs; rework the deploy-workflow guards and the alert's stage table; note in the infra docs that a downstream deployment takes the action too.
**Status:** passed

## Must-haves

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Both jobs call `./.github/actions/yarn-install` as step `install` after the Node setup, with no with/env/if; no Yarn step left in deploy.yml | VERIFIED | deploy.yml lines 149 and 523; grep of non-comment `corepack enable` and `actions/cache/` in deploy.yml: 0; no YARN_* outcome lines |
| 2 | Action is composite with name, description, no inputs/outputs; four steps byte-identical to the old deploy job copy plus `shell: bash` on both run steps; cache pins at 55cc834… `# v6.1.0` | VERIFIED | Read the action; diffed against the pre-change deploy job's steps (`git show 6a7c47324^`) with `shell: bash` lines removed: identical but for whitespace; two pins at the SHA with the tag comment |
| 3 | Alert reads only `INSTALL_OUTCOME` under `setup`; stray-outcome guard exists | VERIFIED | deploy.yml 995 and 1022; `alertStrayOutcomes` cases in deploy-workflow.test.ts pass |
| 4 | deploy-workflow.test.ts holds the Yarn rule on the action and an install-step rule per job, each red on mutated copies | VERIFIED | `yarn test:unit:infra` green (below) |
| 5 | workflow-errexit.test.ts runs the install step under `bash --noprofile --norc -eo pipefail`; sweep covers local actions | VERIFIED | Suite green; summary reports the sweep's Yarn cases as two, titled with the action path |
| 6 | Guards reach `.github/actions/`: local-actions.test.ts with `actionViolations`; Dependabot `directories` `/` and `/.github/actions/*`; writer scan on `.github/` with a fixture | VERIFIED | dependabot.yml read; `WRITER_DIRS` starts with `'.github/'`; parity gate 115 passed; `yarn assert:hosted-settings-parity` exit 0 |
| 7 | infra README and deploy guide tell a downstream repository to take the action with deploy.yml | VERIFIED | README: 3 mentions (pipeline paragraph, red-run paragraph, Adding a deployment), `local-actions.test.ts` in the guards row, old errexit clause gone; guide: 1 mention |

## Gates run here

- `yarn test:unit:infra`: 29 files, 1003 tests passed, exit 0 (count includes other batch items).
- `yarn lint:workflows`: "actionlint found nothing in 4 workflows", exit 0.
- `yarn workspace @openvaa/repo-gates test:unit tests/hostedSettingsParityGate.test.ts`: 115 passed.
- `yarn assert:hosted-settings-parity` and `yarn assert:comment-hygiene`: exit 0.

## Known accepted limitation

The action has not run on a real runner; the phase-end CI evidence run is the first observation. Not counted as a gap.

## Notes (non-blocking)

- actionlint reports a missing-description finding once per action, not once per call (summary documents the deviation from the plan's expectation).
- Residual: actionlint does not shellcheck composite steps; general shellcheck warnings on future edits of the two scripts are not caught (documented as T-261204-i86-05, accepted).

## Gaps

None.
