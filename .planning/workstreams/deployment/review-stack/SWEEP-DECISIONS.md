# v2.17 review stack — sweep decisions

**Answered by the operator, 2026-12-04:** the ★ option everywhere except F3, F4, I2 and I3, which are ticked below.

The five sweepers reviewed slices 02 to 11 of the stack (records: `disposition-*.md` beside this file) and fixed what
was clearly a defect. These 12 items are design choices, so they are yours.

**How to fill it in:** each item lists its options as checkboxes, one marked ★ RECOMMENDED. Leave all of an item's
boxes unticked to take the ★ option; tick another box to overrule it. Write any note under the item.

Every fix goes on the source branch before the stack is cut. Items marked **(todo)** in their ★ option leave the code
as it is and add a pending todo.

---

## Frontend

### F1. The `AppLogo` invert filter can never apply (slice 06)
`inverseSrc = $derived(logo?.urlDark ?? logo?.url)`: the fallback to `url` means the documented `invert` filter for a
logo with no dark version never runs. This is old behaviour, kept when the branch rewrote these lines.
- [ ] ★ RECOMMENDED: keep the behaviour; correct the docstring and the generated docs page to say a logo with no dark
  version is shown as it is. No deployment looks different.
- [ ] Make `inverseSrc` just `logo?.urlDark`, so such a logo is inverted in dark mode as documented. Every deployment
  with a logo but no `urlDark` changes its look in dark mode.

### F2. `shallow && type === 'goto'` written at 8 sites (slices 06 and 07)
`PreventNavigation`, `layoutContext` (2), `LogoutButton` (2), `routes/+layout.svelte` (3). The migration tool added
them; nothing in the app makes a shallow navigation today, and nothing says why a shallow `popstate` is not skipped.
- [ ] ★ RECOMMENDED: extract one documented `isShallowGoto(navigation)` in `#lib/utils/` and use it at all 8 sites.
- [ ] Keep the inline checks and write the reason once, at one of them.
- [ ] Leave as is.

### F3. "The `isDefault` locale, else the first" written four times (slices 02 and 06)
In `i18n/utils/instanceMessages.ts` (new), `i18n/init.ts`, `LocalServerDataProvider` and app-shared's
`storedAnswers.schema.ts`. All agree today, because the settings schema refuses a second `isDefault`.
- [ ] ★ RECOMMENDED: leave it **(todo)**: one `defaultLocaleCode()` in `@openvaa/app-shared` for a later phase.
- [x] Consolidate now into `@openvaa/app-shared` and use it at all four sites.

### F4. SvelteKit 3.4 deprecations left by the migration (slices 06 and 07)
`goto(…, { replaceState })` at 5 sites (use `replace`), and `invalidateAll` in 11 files (use `refreshAll`, which
treats `page.state` differently). Both still work in Kit 3; no removal date.
- [ ] ★ RECOMMENDED: leave them **(todo)** for the next Kit major.
- [ ] Rename only `replaceState` → `replace` now (and its three test pins); `invalidateAll` stays as a todo.
- [x] Migrate both now.

### F5. Old planning references in comments this branch did not change (slice 06)
About 30 comment blocks in 8 files (heaviest: `supabaseAdapter.concurrency.test.ts`, `adminJobLifetime.test.ts`),
outside the diff, so no reviewer of the stack sees them.
- [ ] ★ RECOMMENDED: leave them **(todo)** for a whole-tree hygiene pass.
- [ ] Sweep them now (they then join the diff of slice 06).

## Tests and docs

### T1. The merged `createContestantEntityPages` fixture is 180 lines (slice 05)
Over the checklist's ~150, and 14 of its 20 steps are used by one spec each.
- [ ] ★ RECOMMENDED: keep it as the one owner of "the pages of one entity", as `tests/README.md` describes it.
- [ ] Move the single-spec steps into their two specs (needs targeted E2E of three projects).

### T2. The deployment guide narrates two deploy defects (slice 09)
`deployment/+page.md`: "Observed on staging, 2026-12-02 … an array Terraform writes in no stable order, which the
hash now puts in order; … which the gate now reads".
- [ ] ★ RECOMMENDED: trim to the outcome: "Observed on staging, 2026-12-02: with the two reviews, run 46881146815 ran
  every step green."
- [ ] Keep the sentence.

### T3. The public operations page names sitting scripts kept in `.planning` (slice 09)
Four filenames, e.g. `190.1.1-16-restore-drill-sitting.sh`, on a page of the public developers' guide.
- [ ] ★ RECOMMENDED: say "in an unattended sitting" and drop the filenames and the planning-record pointers.
- [ ] Keep the filenames.
- [ ] Move the drill and rotation observations to the infra runbooks; the guide keeps only the procedures.

## Infrastructure and root tooling

### I1. `yarn lint:workflows` does not lint `main.yaml` (slice 11)
It checks 3 workflows. actionlint on `main.yaml` by hand gives one style finding (SC2129) in "Read the local Supabase
connection details".
- [ ] ★ RECOMMENDED: group that step's redirects into one `{ …; } >> "$GITHUB_ENV"` and add `main.yaml` to the gate.
- [ ] Leave `main.yaml` out, as today.

### I2. `deploy.yml` repeats the Yarn steps in two jobs (slice 11)
About 80 identical lines in `checks` and `deploy`, asserted step by step by `deploy-workflow.test.ts` and named by
step id in the alert's stage table.
- [ ] ★ RECOMMENDED: keep the two copies.
- [x] Move them into a local composite action (changes the steps the deploy job runs; tests and the stage table
  reworked; the downstream deployment must take it too).

### I3. `load-check.sh` and `relay-refusals.sh` accept only `https://staging.openvaa.org` (slice 10)
The bootstrap map now also holds `nuorten-2027`, which cannot aim either tool at its own domain.
- [ ] ★ RECOMMENDED: keep them staging-only evidence tools, say so in each header and the infra README **(todo)** for
  wider targets.
- [ ] Accept the `domain` of any entry of `infra/bootstrap/deployments.auto.tfvars.json`, still behind
  `--confirm-target`.
- [x] Accept any `https://` origin behind `--confirm-target`.

### I4. Runbook evidence rows cite `.planning` record ids (slice 10)
E.g. "record `189.1.2-13-deploy`" in `infra/bootstrap/README.md` and the staging runbooks; two such rows are already in
the base.
- [ ] ★ RECOMMENDED: keep the convention: each row names its record, which is where the full evidence is.
- [ ] Cite only the run, commit and date, and drop the record ids in all three runbooks.

---

| Section | Items |
| --- | --- |
| Frontend | 5 |
| Tests and docs | 3 |
| Infrastructure and root tooling | 4 |
| **Total** | **12** |
