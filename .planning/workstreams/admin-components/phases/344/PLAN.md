# Phase 344: close

Requirements GEN-01, A11Y-01. Status: in progress.

1. Look at every Admin page in the browser at 1440 and 375 px and fix what is still in the old form: save bars that show with nothing to save, phone tables that scroll sideways, headings and texts that are not in the new style, the contestant's separate picture upload.
2. `OptionList` in the kit; the markup guard passes again. The kit's reference (`.claude/skills/components/admin-kit.md`) and the developers' guide describe the new parts.
3. Browser specs follow the new markup; the accessibility scans pass at both sizes.
4. The full suite.
5. The SaaS repository takes the change with a sync, and its own pages use the changed parts.
6. Pictures at both sizes and the list of choices for the operator's checks.
