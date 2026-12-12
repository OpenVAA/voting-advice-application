# Stack Research — v2.21 Admin App: Component Harmonisation & Question Editing

**Domain:** Admin UI kit + bulk tabular/JSON import-export of questions and categories
**Researched:** 2026-12-12
**Confidence:** HIGH for versions (npm registry read directly) and repo facts; MEDIUM for library-fit judgements

## Bottom Line

Add **one** runtime library at most for this milestone, and possibly two:

1. **Nothing for CSV.** Promote the RFC 4180 reader/writer the repo already has (`apps/frontend/scripts/translation-review/csv.ts`, 109 lines, tested) to a shared module.
2. **Nothing for validation.** Use zod 4 from the catalog (`zod: ^4.6.6`). It is already in `@openvaa/app-shared`, which holds the `*.schema.ts` files.
3. **Nothing for tables.** Extend the hand-rolled `AdminTable`. TanStack Table v9 now has a Svelte 5 adapter that works, but it does nothing these lists need.
4. **XLSX, if it is in scope:** `read-excel-file` + `write-excel-file`, each pinned to an exact version and lazy-loaded on the client. Do not use SheetJS (`xlsx`) or `exceljs`.
5. **Component library, conditionally:** `bits-ui` (headless, runes-native) is the only candidate worth adopting, and only for the primitives the audit shows native HTML + DaisyUI cannot deliver accessibly: combobox, menu and popover. Never use its Dialog. Do not add any styled kit (shadcn-svelte, Skeleton, Flowbite-Svelte).

## Grounding: What the Repo Has Now

| Fact | Source |
|------|--------|
| Svelte `^5.57.1` (registry latest 5.60.2), SvelteKit `^3.4.0`, Vite `^8.3.3` | root `.yarnrc.yml` catalog |
| Tailwind `^4.3.3` (latest 4.3.5), `@tailwindcss/vite`, DaisyUI `^5.8.2` (latest 5.8.3) | catalog; `apps/frontend/package.json` devDeps |
| zod `^4.6.6` (latest 4.6.7) in frontend, app-shared, dev-seed, llm, question-info, argument-condensation | catalog + 6 package.json files |
| **No** valibot, papaparse, xlsx, exceljs, bits-ui or @tanstack anywhere | grep of all workspace package.json |
| `npmMinimalAgeGate: 7d`, `enableScripts: false` | `.yarnrc.yml`: a new dependency cannot resolve to a release under 7 days old, and cannot run install scripts |
| `AdminTable.svelte` (145 lines): caption, `<th scope>`, row headers, sticky column, focusable scroll region, page-scoped selection with an indeterminate select-all, snippet cells, unit-tested | `apps/frontend/src/lib/admin/components/table/` |
| Contestant and pending-task lists are **server-paginated and filtered** through URL query state (`listQuery.ts`, `queueQuery.ts`) | `apps/frontend/src/lib/admin/contestants/listQuery.ts` |
| A hand-rolled CSV with a UTF-8 BOM, CRLF and RFC 4180 quoting; its reader **auto-detects `,` vs `;`** (Finnish/Swedish Excel saves with `;`) and rejects non-UTF-8 input with an actionable message | `apps/frontend/scripts/translation-review/csv.ts` + `csv.test.ts` |
| Modals are native `<dialog>` + `showModal()`, tracked in `openDialogs.ts`. The View Transition name-strip invariant keys on `document.querySelector('dialog[open]')` | `lib/components/modal/openDialogs.ts`, `lib/utils/viewTransition.ts:60` |
| Pointer/touch drag reordering already exists as an attachment | `lib/components/ranking/sortable.svelte.ts` |
| `bulk_import` resolves `questions.category` → `question_categories.external_id` | `apps/supabase/supabase/schema/501-bulk-operations.sql:125-127` |

## Recommended Stack

### Core Technologies (unchanged: reuse)

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| zod | catalog `^4.6.6` (latest 4.6.7, 2026-10-12) | Import-row and JSON-document schemas, shared by client preview and server action | Already the repo's schema library in six workspaces, and `app-shared/src/data/schemas/` is the established home. zod 4 ships `z.toJSONSchema()` (verified present in the installed copy), so the JSON import format can publish a JSON Schema for operators with no second tool |
| DaisyUI 5 + Tailwind 4 | catalog | Visual layer of the harmonised Admin kit | Already themes the whole app from `staticSettings`. A second styling system would split the tokens |
| `AdminTable` (in-repo) | — | Question and category lists | Already WCAG-shaped and tested. The question list is small (tens, rarely a few hundred rows per project), grouped by category, and reordered by drag: none of that is what a table engine provides |
| `csv.ts` (in-repo, to be promoted) | — | CSV read/write | Pure `TextEncoder`/`TextDecoder`, so it runs unchanged in the browser and in Node. It already handles the hard locale case (`;` delimiter from fi/sv Excel, BOM, non-UTF-8 detection) |
| `sortable.svelte.ts` (in-repo) | — | Drag reordering of questions and categories | Exists, handles pointer/touch/Escape. Pair it with keyboard move-up/down buttons for WCAG 2.1.1 |

### Supporting Libraries (new, conditional)

| Library | Version to pin | Purpose | When to Use |
|---------|----------------|---------|-------------|
| `read-excel-file` | `9.3.22` exact (2026-12-05; latest 9.3.26 is inside the age gate) | Parse `.xlsx` in the browser (`read-excel-file/browser`) | Only if XLSX import is a requirement and not just CSV. Deps: `fflate`, `saxen`, `unzipper-esm`, `worker-f` (no native code, no install scripts) |
| `write-excel-file` | `4.1.3` exact (2026-12-05; latest 4.1.13) | Write `.xlsx` (questions + categories as two sheets) in the browser (`write-excel-file/browser`) | Same condition. Deps: `fflate`, `archiver-node` (the latter is used only on the `/node` entry) |
| `bits-ui` | `^2.24.0` (latest 2.24.1, 2026-12-11; 2.24.0 clears the gate) | Headless, WAI-ARIA-patterned Combobox / DropdownMenu / Popover, styled with DaisyUI classes | Only if the component audit finds primitives with no accessible native/DaisyUI form, e.g. a searchable category picker or a row-actions menu. Peer: `svelte ^5.33.0` (we are on 5.57+) **and `@internationalized/date ^3.8.1`, a required peer even if no date component is used**. Deps: `runed`, `svelte-toolbelt`, `@floating-ui/dom`, `tabbable` |

**Pin the XLSX pair exactly (no caret).** `read-excel-file` has had 51 releases and 9 major lines in 2026, and both packages shipped several releases on 2026-12-05 and 2026-12-11 alone. A caret range would make the importer's behaviour drift on every lockfile refresh. Wrap both behind one internal `tabular` adapter so they can be swapped.

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| axe-core `~4.13.0` (existing) | Unit-level a11y gate on each harmonised component | Already in frontend devDeps. Apply it to every kit component, and to any bits-ui-backed component in particular |
| `z.toJSONSchema()` | Emit `question-import.schema.json` for the JSON format's documentation | A build-time or test-time snapshot, so a schema change shows in review |

## Installation

```bash
# Only if XLSX is in scope (exact pins; the 7-day age gate rejects newer releases)
yarn workspace @openvaa/frontend add read-excel-file@9.3.22 write-excel-file@4.1.3

# Only if the audit justifies a headless primitive library
yarn workspace @openvaa/frontend add bits-ui@^2.24.0 @internationalized/date
```

No catalog entry is needed: each would be used by one workspace (the catalog convention is for deps shared across 2+). If the import schema and the CSV module move to `@openvaa/app-shared` (recommended so dev-seed can reuse them), they bring no new dependency there.

## Integration Points

1. **Schema lives in `packages/app-shared/src/data/schemas/questionTransfer.schema.ts`.** One zod schema per row type (category, question), keyed by `externalId`. A question names its category by `category: <externalId>`. Localised fields appear as one column per project locale in the tabular form (`text.fi`, `text.sv`, ...) and as `{ fi, sv }` objects in JSON. Both forms normalise to the same zod-validated object before anything is written. Choices (`choices` for single/multiple choice, ranking) are a JSON cell in the tabular form, because flattening variable-length choice lists into columns loses round-trip fidelity.
2. **Parse client-side, validate on both sides, write server-side.** The browser parses (CSV/XLSX/JSON) → zod `safeParse` → shows a per-row preview and diff (create / update / draft-category-created / error) → submits **normalised JSON** to a SvelteKit form action. The action re-validates with the same schema and calls `bulk_import` under the admin's session, so it goes through RLS and the RPC's validation, never around them. The raw spreadsheet never reaches the server, so no server-side zip parsing.
3. **Draft categories** are created by inserting the missing category rows into the *same* `bulk_import` payload ahead of the questions (the RPC already processes `question_categories` before `questions`). This keeps one transaction, with no new RPC needed for the FK. Where draft state is stored is an architecture question, not a stack one.
4. **Lazy-load the XLSX libraries** with `await import('read-excel-file/browser')` inside the import handler, so they stay out of the admin route's initial chunk and never enter the voter bundle.
5. **CSV module move:** move `csv.ts` to a shared location (e.g. `packages/app-shared/src/utils/csv.ts`) and have `scripts/translation-review` import it from there. Its `CannotDecideError` wording needs localisation via Paraglide messages for the UI path (return error codes, not English strings).
6. **bits-ui, if adopted:** wrap each primitive in an in-repo component under `apps/frontend/src/lib/admin/components/` (or `lib/components/` if the voter app may use it) so callers never import `bits-ui` directly. Style it with DaisyUI classes via `concatClass`. Use it for Combobox, DropdownMenu and Popover only.

## Alternatives Considered

| Recommended | Alternative | When the Alternative Would Win |
|-------------|-------------|--------------------------------|
| In-repo `AdminTable` | `@tanstack/svelte-table` 9.3.2 (Svelte 5 native: `createTable`, rune-aware atoms, `FlexRender`, tree-shakeable `tableFeatures`) | If an admin list needs client-side multi-column sort + filter + column visibility/resizing on thousands of in-memory rows. Our lists are server-paginated (contestants) or tiny (questions). TanStack is headless, so it would still need `AdminTable`'s markup and would only replace ~40 lines of selection logic |
| In-repo `csv.ts` | `papaparse` 5.7.1 (MIT, zero deps, ~19 KB min, streaming, workers) | If imports reach tens of MB or need streaming. Question sets are kilobytes. papaparse's delimiter guessing is also less predictable than our explicit `,`/`;` header-row rule |
| `read-excel-file` + `write-excel-file` | **CSV + JSON only, no XLSX** | Strong option for the first phase: Excel opens our BOM'd CSV correctly, and the existing reader accepts what Excel saves back. Add XLSX only if operators need multi-sheet files or hit CSV encoding friction |
| zod 4 | valibot 1.6.0 | Never here. Smaller bundles, but a second schema dialect beside six zod workspaces is pure cost |
| `bits-ui` (headless) | Native HTML + DaisyUI only | **The default.** Native `<select>`, `<dialog>`, `<details>`, DaisyUI `tabs`/`table`/`join` already cover list/edit/reorder/delete. Adopt bits-ui only on audit evidence |
| `bits-ui` | `melt` 0.44.0 (next-gen Melt, runes) | If you want builder attachments instead of components. Still pre-1.0, last release 2026-01-04. Riskier than bits-ui, which is built on the same ideas and released 2.24.x this month |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `xlsx` (SheetJS) from npm | The npm registry's latest is still **0.18.5 (2022-03-24)**, which is affected by CVE-2023-30533 (prototype pollution, fixed 0.19.3) and CVE-2024-22363 (ReDoS, fixed 0.20.2). Fixed builds are only on `cdn.sheetjs.com` as tarball URLs, which bypass the registry, the 7-day age gate and normal audit tooling. `cdn.sheetjs.com` is also **unreachable from this cloud session's network (HTTP 403)**, so it may fail the same way in CI/Docker builds. Its 7.5 MB unpacked size is also far beyond the need | `read-excel-file` / `write-excel-file` |
| `exceljs` 4.4.0 | Last release 2023-10-19, 21.8 MB unpacked, Node-first deps (`archiver`, `unzipper`, `tmp`, `fast-csv`), and a heavy, awkward browser build | `read-excel-file` / `write-excel-file` |
| `@melt-ui/svelte` 0.86.6 | Legacy store-based Melt, last release 2025-03-28, peer still lists Svelte 3/4. The project is runes-forced | `bits-ui` (or `melt` if builders are wanted) |
| `shadcn-svelte` 1.8.2 | A copy-in generator over bits-ui with its own CSS-variable theme (`--background`, `--primary`, ...) and `tailwind-variants` styling. It clashes with DaisyUI's theme tokens and adds a second design system to keep in sync | bits-ui directly, styled with DaisyUI classes |
| `@skeletonlabs/skeleton-svelte` 5.0.7 | A full Tailwind 4 design system with its own theme presets, built on ~30 `@zag-js/*` machines. Coexisting with DaisyUI means two competing component class vocabularies | DaisyUI (+ bits-ui) |
| `flowbite-svelte` 1.33.1 | Own design system. Pulls in `apexcharts`, `date-fns`, `flowbite`, `tailwind-variants`. Latest stable is from 2026-04-07 while 2.0 sits in `next` (a churn ahead) | DaisyUI (+ bits-ui) |
| bits-ui `Dialog` / `AlertDialog` (even if bits-ui is adopted) | It renders a portalled `div[role=dialog]`, not a native `<dialog>`. `viewTransition.ts` strips View Transition names only when `dialog[open]` exists, and `openDialogs.ts` (Escape ordering, layout drawer) tracks `HTMLDialogElement`s. A bits-ui dialog would silently break both invariants | The project's `Modal` / `ConfirmationModal` |
| Server-side parsing of uploaded `.xlsx` | Puts a zip/XML parser (zip-bomb and XXE-class surface) on the server for no gain | Parse in the browser. The server only accepts normalised JSON and re-validates it with zod |
| A drag-and-drop library (`svelte-dnd-action`, `@dnd-kit` ports) | The repo already has a tested pointer/touch sortable attachment | `sortable.svelte.ts` + keyboard move buttons |

## Stack Patterns by Variant

**If the requirement is CSV + JSON only (recommended for the first import phase):**
- Zero new dependencies. Shared `csv.ts` + zod schema + `bulk_import`.
- Because the format, validation and draft-category logic are the hard part, and XLSX is a serialisation detail that can be added later behind the same adapter.

**If XLSX is required:**
- Add the pinned `read-excel-file`/`write-excel-file` pair, browser entries only, dynamically imported.
- Read cells as strings (no date/number coercion) to keep `externalId`s like `001` intact.

**If the audit finds three or more ad-hoc popover, menu or combobox implementations:**
- Adopt bits-ui for exactly those primitives, behind in-repo wrappers, and run the axe gate on each.

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| bits-ui 2.24.x | svelte ≥5.33 (have ^5.57.1), Tailwind 4 (headless, so no Tailwind peer) | Requires the `@internationalized/date` peer. Unstyled, so it coexists with DaisyUI 5 |
| @tanstack/svelte-table 9.3.2 | svelte ^5.0.0, table-core 9.3.1, @tanstack/svelte-store ^0.12.3 | Not recommended, but compatible if needed later. The v8 `@tanstack/svelte-table` was Svelte 3/4 stores. The v9 line is the runes one |
| read-excel-file 9.3.22 / write-excel-file 4.1.3 | Node ≥18, modern browsers; ESM `browser` entries | Pure JS (`fflate`), so `enableScripts: false` is no obstacle |
| zod 4.6.x | TS ^6.0.3 (catalog) | Already in use repo-wide. `toJSONSchema` is available |
| papaparse 5.7.1 | any | Not recommended (see Alternatives). `@types/papaparse` 5.5.2 would also be needed |

## Sources

- npm registry metadata, read directly on 2026-12-12: `registry.npmjs.org/{bits-ui, melt, @melt-ui/svelte, shadcn-svelte, @skeletonlabs/skeleton-svelte, flowbite-svelte, @tanstack/table-core, @tanstack/svelte-table, papaparse, xlsx, exceljs, read-excel-file, write-excel-file, valibot, zod, daisyui, tailwindcss, svelte}`: versions, dates, peers, deps, licences, unpacked sizes (HIGH)
- `@tanstack/svelte-table@9.3.2` tarball type declarations (`createTable`, `createTableHook`, `FlexRender`, rune-aware atoms) (HIGH)
- `read-excel-file@9.3.22`, `write-excel-file@4.1.3`, `papaparse@5.7.1` tarballs: deps and `./browser` exports (HIGH)
- [NVD CVE-2024-22363](https://nvd.nist.gov/vuln/detail/CVE-2024-22363), [NVD CVE-2023-30533](https://nvd.nist.gov/vuln/detail/cve-2023-30533), [SheetJS issue #2961: publish 0.19.3 to npm](https://git.sheetjs.com/sheetjs/sheetjs/issues/2961), [Snyk xlsx](https://security.snyk.io/package/npm/xlsx): fixes distributed via the CDN only (MEDIUM; npm's 0.18.5 confirmed HIGH from the registry)
- Repo files cited inline above (HIGH)
- Not reachable from this session: `tanstack.com` (DNS blocked) and `cdn.sheetjs.com` (HTTP 403). TanStack facts came from the published package instead
