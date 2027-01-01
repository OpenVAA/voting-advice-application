# Phase 336: decisions

The operator went on 2026-12-29: "work greedily as far yourself as possible and leave the hard choices for me tomorrow, possibly to retroactively change." His four rulings and the spike (052) are the design; the rest are defaults he may change.

## Ruled by the operator

- No second column for the quick results while answering.
- Two columns from 900 px with a narrow list, equal from about 1024 px.
- "Edit my answers" opens on the left.
- The column slides in from its own side of the screen.
- Generic: any popup of the app that goes through the drawer can take the column.

## Taken as defaults, open to change

| Choice | Taken | The other way |
| --- | --- | --- |
| Beside the results when nothing is open | Nothing: the list stands in the middle as before | The voter's answers at the left all the time; the list then changes sides whenever a candidate is opened |
| Cards beside an open column | As they are | Slimmer cards |
| An answer changes the order | The list stays where it is | The list follows the open candidate |
| Another candidate is opened | Takes the open one's place, and Back closes the column | Back goes through every candidate opened |
| Something opens at the other side | What was open closes: never three columns | Three columns on very wide screens |
| Filters | In the column, and in the drawer on a phone, in place of their own dialog | Their own dialog everywhere |
| Contestant App | Has the columns too | Voter App only |
| Admin App | Later: it fills the window and has no drawer | |
| Consent, confirmations, saved answers, feedback | Stay dialogs over the page | |
| Comparison | Needs about 1244 px for two columns, since its table is wide; a drawer below that | Narrower table |
| The setting "best matches while editing" | Matters only where there is no room for a column | |
| The open candidate's card | Outlined in the results | Not on the bookmarks page |
| 900 to 1024 px | The cards reach the edge of the screen | |

## Readings of the comments on 333 and 334 (tip 16dddce51)

- The election selector of the bookmarks page does not change the election of the results.
- The dialog of saved answers comes once per tab when the app opens, after the consent, and not on the question and results pages.
- An entity's opinions keep the entity's answer in view while the voter's is edited; the comparison hides them.
