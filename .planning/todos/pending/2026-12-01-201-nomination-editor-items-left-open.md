---
created: 2026-12-01
title: Nomination editor and write-path items Phase 201 left open
area: Contestant app / Supabase / E2E
severity: minor
source: "Phase 201 close (201-07): the items of the write-path todo and the states todo the phase did not take"
tags: [contestant, supabase, tests, improvement]
keywords: [nominations, set-entity-nominations, nomination-editor, e2e-coverage, pgtap]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "supabase"
  app: "contestant"
  type: "test"
  type2: "tech-debt"
  size: L
  prod_risk: M
  user_visible: no
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Grab-bag of ~25 items; several await operator rulings; split before scheduling"
---

Filed by Phase 201 from the two Phase 177 todos it closed (`completed/2026-10-11-177-nomination-write-path-checks-the-database-does-not-make.md`, `completed/2026-10-11-177-states-held-by-component-cases-and-seen-in-no-browser.md`). Each item keeps its number in its source todo.

## From the write-path todo

- **3. A named parent is not held to the listed options.** Ruled by the operator 2026-12-01: a parent need not be among the listed options (a candidate may name a non-confirmed party); no refusal is built. Kept here so the ruling stays findable beside the open items.
- **4. Two saves that create the same parent's nomination at once are not reconciled.** Documented, untested; pgTAP runs no two sessions. The phase changed nothing here.
- **5. The faction pairing of the parent policy.** Operator's option (b) open; factions are out of scope.
- **6. An alliance's editor holds `nomination.create_parent`** it cannot use. Not in the phase's requirements.
- **7. Whether the two rules of `enforce_nomination_confirmation` should swap.** The operator's.
- **8. The refusal message still speaks of a candidate.** A wording change asserted whole in pgTAP; not in the phase's requirements.
- **9. `public.nomination_shape_rule` is callable by `anon` and `authenticated`.** Exposure of a fixed matrix; not in the phase's requirements.
- **10. An entity editor's DELETE reaching `cleanup_storage_on_delete` with an object present.** No dataset has a nomination object.
- **11. Roles no pgTAP fixture impersonates** in files 23, 43 and 08.
- **12 (rest). Unasserted cells of file 43** other than the parent of another project (asserted since 177.1) and the tenancy cells file 61 now holds.
- **13. `entity` over a stored link to another nomination of the same party** repoints and unconfirms; asserted by no test.
- **14. Nothing of `set_entity_nominations` runs through PostgREST in pgTAP**; the writer's integration test runs in no CI job.

## From the states todo

Behaviour read from the code, never opened in a browser (the phase's requirements are the editor's states, scans and reads; these are outside them):
- **14. The elections address under "start from the constituency" with a constituency that holds no admissible election.**
- **15. The shared `ConstituencySelector` for a voter with one election and `useSingleGroup`.**
- **17. `mostSpecificConstituency` picks the constituency with the fewest group members.**
- **18. A frame between the load's rerun and the settings effect** in which the nominations view could render `editable: false` with no note.
- **19. The server-rendered markup of the view's six states and of the two selection steps** unchanged by hydration.
- **20. The page staying mounted through the rerun after a save**, observed for the entity layout only.

Assertions never seen red (each needs its own planted break; the phase made planted breaks for its own new tests only):
- **21. `stale:` and `closing:`.**
- **22. The assertions after the first read of each `nominations-view:` test**, the `holds:` tests, and the changed tests of `perm-no-nomination.spec.ts` and `perm-organization-editing.spec.ts`.
- **23. The later steps of `focus:`, `keys:`, the field-limit test and each phone test.**

Test-harness risks:
- **25. A killed run that left an application-written nomination under a seeded one** makes the next run's first clear fail. The lasting fix is in the shared clear.
- **26. The undiagnosed `177-20-planted-p1` timeout** of the "Other" row press on a page that scrolls sideways.
- **27. `clearWrittenNominations` of the no-nomination dataset** has never run with a row to clear.
- **28. No gate holds the generated route map current.**
