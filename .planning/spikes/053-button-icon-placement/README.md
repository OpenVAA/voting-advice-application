---
spike: 053
idea: voter-compare
name: button-icon-placement
workstream: voter-compare
type: comparison
validates: "Given the common Button in the places where it is used now, when its icon placement follows one rule, then each place shows what changes, and which callers need an edit"
verdict: VALIDATED
related: [048, 052, 054]
tags: [svelte5, button, design, rtl, test-bed]
---

# Spike 053: where the icon of a button stands

Phase 338, R11. The rule works in every place tried.

## Asked for (operator, 2026-12-30)

> If the button has bg, put the icon first unless it's an arrow pointing forward, controlled by icon pos prop start|end but with those defaults; if there's no bg, use the same defaults but don't make the button full width so that the icons cleave to the text

After the first look (operator, 2026-12-30):

> For the buttons, just make the buttons narrower when no bg and no icon as well

## How to run

`./run.sh` serves it on http://localhost:5202. `./build.sh` makes `dist/index.html`, one file that opens without a server; `node checks.cjs shots` checks it. `node census.mjs` lists the uses; copy it into `apps/frontend` to run it, where `svelte/compiler` resolves.

## What to expect

Twenty-one places of the Voter, Contestant and Admin Apps, each drawn twice, today and new, with a measured line of what differs. The places copy the pages' markup; `QuestionActions`, `ButtonWithConfirmation` and `InfoBadge` are the app's own. `ButtonNew.svelte` is today's file with the placement changed.

## Found

- **No caller needs `iconPos` for a side.** 48 uses set the side they would get by default, and one (`FeatureJobs`, `create` at the right) sets the other. All of them can drop the prop.
- **About 40 uses change side**, from after the text to before it. Most are in the Admin App (questions, branding). In the Voter App: the saved answers dialog, Compare, Save answers, the results button in the top bar. In both signed-in apps: Log out.
- **The docs are wrong today.** `Button` says that the position is `left` by default except for `main`. The code says `right` for all, which is why those 40 are where they are. In a full-width button without a background this puts icon and text at the far end, as in the saved answers dialog.
- **Icon above the text is a third position**, used by `QuestionActions` and `OpinionQuestion` (6 buttons). `start | end` has no room for it, so `top` has to stay as a value or become a variant. `bottom` has no users.
- **Without the full width the page decides where the button stands.** In a centred column it is in the centre, in a list or a block at the start. The contestant's task list keeps its column of icons; Read more and Log out move to the centre.
- **`QuestionActions` needs an edit** in its `tight` form: its Next must stand at the end of its cell (`justify-self-end`), and Delete in the middle.
- **Text-only buttons: 84 set no width of their own, and most need nothing**, since their page centres them already. These places stretch the button or are a plain block, so the narrower button would fall to the start, and the page has to centre it: `PasswordSignIn` (2), `Video`, `Feedback` (try again), `SurveyPopup`, `OpinionQuestion` (edit), `EntityCard` (show all), the Admin App's login (Voter App), the results layout (clear answers), the bookmarks page (clear), `ClearAnswersModal` (2) and the `(located)` layout. `RankingInput` (start over) is to be looked at. Read from the markup, not seen in the running app.
- In `NameChangeRequest` and `RowActions` the column says `items-start`, so their text-only buttons move from the centre to the start, in line with what is around them.
- `ml-`/`mr-` in the label become `ms-`/`me-`, so that the text is centred also from right to left. The arrows themselves are not mirrored in the bed, today or new.
- The press area of a button without a background gets narrower. All stay at 44 px or more.

Checked at 320, 390, 476 and 640 px, from right to left and with every option once: nothing sticks out. axe (WCAG 2.1 A and AA) is clean in light, dark and with the icon beside the text. Not checked: the real pages with the new button, Safari, Firefox, other languages.

## Taken as default

With a background the icon is at the edge and the text in the middle, as today. The operator was asked and did not change it. The bed also shows the icon beside the text.

## For the build

- `iconPos?: 'start' | 'end' | 'top'`, with no default in the type; the component picks `end` for `next`, `skip` and `skipNext`, else `start`.
- `w-fit max-w-full` in place of `w-full` for every button without a background, unless its icon is on top. `w-auto` on such callers can then go.
- `iconPos` is passed on by `ButtonWithConfirmation`, `ContactSupport` and `Expander` (its own prop); the generated component docs and the downstream contract page name it. `$extension` exports are a contract: a downstream page with `left` or `right` breaks.
