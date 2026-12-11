---
spike: 041
name: ranking-keyboard-aria
type: comparison
validates: "Given a pool of unranked items and an empty ranking, when a keyboard or screen-reader user ranks every item and reorders them, then every step is operable, announced, keeps focus off <body>, and passes axe"
verdict: VALIDATED (winner 041a)
related: [043, 044]
tags: [svelte5, a11y, aria, keyboard, live-region, sortable, preference-order]
---

# Spike 041: Ranking — keyboard and ARIA pattern

## What This Validates
Given pool + empty ranking, when ranked and reordered by keyboard alone, then operable, announced, focus never lost, axe-clean.

## Research
WAI-ARIA APG has **no sortable-list pattern**; `aria-grabbed` / `aria-dropeffect` are deprecated (ARIA 1.1). Two practices in the field:

| Approach | Used by | Pros | Cons |
|---|---|---|---|
| a. Explicit move buttons per row (+ live region) | Atlassian Pragmatic DnD guidance, GOV.UK-style lists, our ordered `select-multiple` | Discoverable, named, works with every AT **including mobile screen readers (swipe + double-tap)**, no mode | More tab stops (2 per row) |
| b. "Grab mode": row is a button, Space grabs, arrows move, Space drops, Esc cancels | dnd-kit, react-beautiful-dnd | One tab stop, fast for keyboard users | Arrow keys are unavailable to touch screen-reader users; mode is invisible without instructions; relies on `aria-roledescription` |

## How to Run
`openvaa-stack-up`, `yarn dev`, open `http://localhost:5173/spike/preference-order?v=041a` (or `041b`). Probe: `node .planning/spikes/041-ranking-keyboard-aria/probe.mjs` → `probe-output.json`.

## What to Expect
Empty ranking (dashed box) above, "Not yet ranked" buttons below. Each click/Enter appends; the pool disappears once empty. 041a rows have ▲/▼; 041b rows grab with Space.

## Observability
`spikeLog.svelte.ts`: every add/move/grab/drop/cancel/announce/focus event with timestamps; Export button on the page; exposed as `window.__spikeLog` for the probe.

## Investigation Trail
1. First run: the first Enter did nothing in both variants — the probe pressed before hydration. Waiting for network idle fixed it (probe issue, not component).
2. 041a sent focus to the heading after the last add. Cause: `a?.focus() ?? b.focus()` — `focus()` returns `undefined`, so the fallback always ran. Fixed by choosing the element first. After the last add focus now lands on the new row's Move up button.
3. 041b rows are **keyed** (`(item.id)`). The log showed `blur-while-grabbed` on 2 of 6 moves: Svelte's keyed reconciliation sometimes moves the *focused* node (and sometimes its neighbour instead), and moving a focused node blurs it. Focus is restored after `tick()`, so the probe never saw `<body>`, but a screen reader gets a blur/focus pair → an extra, inconsistent re-read of the row. **Positional rendering** (041a, and today's `SelectMultiplePart`) has 0 blurs. This rules out `animate:flip` on a keyed list unless focus moves are accepted.
4. Pool focus: after each add focus goes to the item that took the clicked one's place, so Enter-Enter-Enter ranks the pool top to bottom; both variants identical (shared `RankingPool`).

## Results
| | 041a buttons | 041b grab mode |
|---|---|---|
| Focus lost to body | 0 | 0 |
| Blur/refocus of the moved row | 0 | 2 of 6 moves |
| Tab stops when complete (5 items) | 8 | 1 |
| Every action announced | yes | yes |
| Works with touch screen readers | yes | **no** (needs arrow keys) |
| axe (wcag2a/aa/21aa/best-practice) | clean* | clean* |

\* only `heading-order`, from the demo page's h1 → h3.

**Verdict: 041a** — the move-button pattern is the accessible baseline (it is the only one that works for VoiceOver/TalkBack on touch), and it is what the ordered `select-multiple` already does, so 043 extracts one behaviour for both. Grab mode is optional sugar for keyboard power users; if wanted, add it as Alt+↑/↓ on the row's buttons (no mode) rather than a separate widget.

Requirements surfaced:
- Render the ranking **by position**, not keyed, so the focused control never moves.
- Announce every action in an always-rendered assertive region, `ANNOUNCEMENT_DELAY_MS` after it (reuse `createLiveAnnouncer`).
- Every control's name carries the item, the action and "rank N of M".
