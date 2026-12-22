# Phase 247: Question Import and Export - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in 247-CONTEXT.md; this log preserves the alternatives considered.

**Date:** 2026-12-15
**Phase:** 247-question-import-and-export
**Areas discussed:** Status & order on update, Answered-question changes, Preview & commit flow, Export scope, Dotted-path columns (raised by the operator)

---

## Status & order on update

| Question | Options | Selected |
|---|---|---|
| `draft` cell on an updated row | Ignore on update ★ / File wins if non-empty / File wins, readiness checked | Ignore on update |
| New question row with `draft: false` | Always draft ★ / Draft unless file says false | Draft unless file says false |
| …amends D6 and SC3; how to handle readiness | Readiness-checked ★ / No check, amend D6 / Back to always draft | Readiness-checked, plus: "for this and any other possible pitfalls always show an info msg to the user, eg when updating rows using empty cells which are treated as no edit to a non-empty base" |
| New category row with `draft: false` | Same rule as questions ★ / Always draft | Same rule as questions |
| `sort_order` cells | Honour if given ★ / Ignore for updates / Ignore entirely | Honour if given |
| Clearing values | No clearing in v1 ★ / Explicit clear token | Explicit clear token |
| Token form | Reserved cell text ★ / You decide the literal | You decide the literal |
| Clear depth | Fields and locales only ★ / Also custom_data keys | Fields and locales only |

## Answered-question changes

| Question | Options | Selected |
|---|---|---|
| Semantic change to an answered question | Acknowledge to commit ★ / Per-row acknowledgement / Refuse in import | Acknowledge to commit |
| Database refusals the browser cannot see | Server check before commit ★ / Only at commit | Server check before commit |

## Preview & commit flow

| Question | Options | Selected |
|---|---|---|
| Location | Own page ★ / Dialog on the list | Dialog on the list |
| Layout | Summary + grouped rows ★ / One flat table | Summary + grouped rows |
| Did you mean | Info only ★ / Remap in preview | Info only |
| Staleness | Refuse, re-preview ★ / Last writer wins | Refuse, re-preview |

## Export scope

| Question | Options | Selected |
|---|---|---|
| Scope | Whole project ★ / What the filters show / Whole by default, filtered optional | Whole project |
| Locale columns | All project locales ★ / Only locales with content | All project locales |
| Rows absent from an import | Left untouched ★ / Offer to unpublish | Left untouched |
| Images | Notice at export ★ / Silent | Notice at export |

## Dotted-path columns (operator: "Consider col.key.subkey format imports")

| Question | Options | Selected |
|---|---|---|
| How far | Import accepts, export stays JSON ★ / Import and export both / Note for researcher only | Free text: "Only use for common cols in export eg localised text by default and add a dropdown setting for subcol expansion (Default, All, None)" |
| Choices too | No, objects only ★ / Yes, by choice id | Yes, by choice id |
| Does Default include choice labels | Yes, choice labels too ★ / No, item fields only | Yes, choice labels too |

★ = recommended option.

## Claude's Discretion

The clear token's literal and its version handling; where the server-side merge runs; the shape of the staleness evidence; the "closest id" metric; export file names, the menu's shape and file limits.

## Deferred Ideas

Remapping in the preview; filtered export; unpublishing or deleting absent rows; clearing `custom_data` or `settings` keys; a translator export, a server dry run, an audit trail.
