---
spike: 047
name: comparing-saved
type: comparison
validates: "Given two to four saved candidates or parties, when the voter compares them, then the differences are readable at 320 px and the order of the questions is useful"
verdict: VALIDATED
related: [046]
tags: [svelte5, comparison, a11y, table]
---

# Spike 047: comparing saved candidates and parties

The code is in `../046-quick-edit-live-results/prototype.patch`. Run `node walk.cjs` with it applied and `yarn dev` running.

## Layouts

| | **a** on the answer scale ★ | **b** table |
| --- | --- | --- |
| Shows | each entity's picture under the choice it picked, the voter's choice filled in | one column per entity, the voter first |
| 390 px | 3 fit without scrolling sideways | the third column is cut off; scrolls sideways |
| 320 px | 4 fit; long choice labels break mid-word | scrolls sideways |
| Questions on a 390 px screen | 3 below the controls | 6 below the controls |
| Editing the voter's answer | in place, same row as 046 | not possible |
| axe (WCAG 2.1 A, AA) | 0 violations | 0 violations |

Recommended: **a** on phones and by default, **b** as a choice on wide screens.

## Order

Four orders were tried: where they differ most, where they differ from you, what all agree on, question order. Recommended default: where they differ most. Categories without an order count as fully different whenever they are not the same, so they fill the top; the build should weigh them down or break ties by the voter's weights.

Pinned questions come first in every order, in the comparison and in an entity's opinions. On result cards they were not tried: 80 cards times each pin is more to draw and to move (see 046), so they need a limit of about two.

## Saved list

- Kept on the device as nomination, entity type and election ids; survives a reload.
- Copying gives plain lines: "Name (Party) - Election, Constituency". The mail link opens the voter's own mail program with the same text. Whether a mail program opens was not tested.

## Found

- **Parties without own answers** show "No answer" on every question when their scores are derived from their candidates, which is the default setting. The comparison must say so and compare the category scores instead, or show the candidates' answers as a derived position, clearly labelled.
- Initials are not enough to tell people apart; use names.
- Not tried: more than four, alliances, a screen reader.
