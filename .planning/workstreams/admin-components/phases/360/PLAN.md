# Phase 360: base

Status: built. Checks passed: freeze guard, schema equivalence (EQUAL), pgTAP 6,618, unit tests, svelte-check, the lint chain, and the browser projects `admin-questions` 109, `admin-contestants` 51, `admin-project-setup` 16 (alone, `--no-deps`).

1. Merge `akita-ship-wip` (7b8e613d2) into `claude/project-thread-h0zeo4`. Migrations 00001–00107 here are applied on the hosted SaaS database and stay byte-identical; the incoming copies of 00094–00102 are dropped and the new ones renumbered 00108–00113, with their manifest lines.
2. Where both sides changed an Admin page or kit part, this branch's v2.28 version stands, moved to what `akita-ship-wip` changed under it: `Button` (`iconPos` start, end, top; no full width without a background), AI drafts in their own table, the second-factor form under `dynamic-components`.
3. Generated files are generated again: the database types, the stored-shape schema, the translation keys, the downstream contract block.

Checks: migration freeze guard, schema equivalence, pgTAP, svelte-check, unit tests, the repository's lint chain, and the browser projects `admin-questions`, `admin-contestants` and `admin-project-setup`.
