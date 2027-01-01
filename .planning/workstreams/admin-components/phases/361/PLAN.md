# Phase 361: shared kit

Status: not started. Source: spike 058, `README.md` (rulings) and `src/` (the test bed's components are the reference for looks, never copied as code).

1. `AdminPage`: title, introduction and main buttons centred as on Home; `icon` beside the title; `back` as a link above it. Forms sit in a centred column, tables take the page.
2. One guard for unsaved changes in the Admin layout (`beforeNavigate` and `beforeunload`), fed by every `FormActions`; pages drop their own.
3. `FormActions`: what is unsaved, Cancel, Save; errors listed in the bar.
4. `SectionTabs`: tabs within a page, kept in the address.
5. Tables: a portrait column, an empty row with its action, compact sticky page controls, a spinner while a filter or sort waits.
6. Every Admin field is the shared `Input`; `FormField`, `Picker`, `DateField` and `ColorField` stay only as thin wrappers where a page needs their layout. Yes/No is a switch; a choice of few is a `RadioGroup`.

Checks: unit tests of each kit part and of every Admin route, svelte-check, lint, the downstream contract block. Browser checks: `admin-a11y-scan` and the Admin projects whose pages change.
