---
phase: 339-bookmarks-and-comparison-as-one-page
requirements: [R25]
---

# Phase 339: Bookmarks and comparison as one page

Built from spike 056, its "Verdict" and "For the build" (`.planning/spikes/056-bookmarks-and-comparison/README.md`).

1. Shared parts: `Menu`, counts and `inverted` on `Tabs`, `onShadedBg` on `AccordionSelect`, `showLabel` on `ScoreGauge`, `shaded` on `EntityCard`; circles and tracks follow `--ghost-fill`.
2. `bookmarks/+layout.svelte` holds both views. `/bookmarks` and `/bookmarks/compare` stay as addresses, so Back leads from one to the other.
3. `ComparisonPicker` (the box of cards) and `EntityComparison` with the sections Score, Basic information and Opinions.
4. The share buttons as one "Share list" menu where there is no room for them side by side.

## Taken without asking

- One entity alone can be compared with the voter's answers.
- "Differ the most" is not offered with one entity.
- Orders other than "By category" sort across the categories, so the category headings are left out.
- Neither the entities nor the questions move while the voter edits an answer. The list does.
- An entity left out of the comparison is in again when the page is opened anew.
- A press on a marker opens the entity's details for a pointer only. By keyboard they open from the cards, so that the markers are not a tab stop each.
