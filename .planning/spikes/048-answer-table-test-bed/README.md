---
spike: 048
name: answer-table-test-bed
workstream: voter-compare
type: comparison
validates: "Given the app's own choice components, when a voter edits many answers in a table, then the results, the opinions view and the comparison can each be tried with every open option"
verdict: VALIDATED
related: [046, 047]
tags: [svelte5, results, comparison, test-bed]
---

# Spike 048: a test bed for the answer table

One HTML page built from the app's real components (`QuestionChoices`, `OpinionQuestionInput`, `QuestionWeightInput`, `EntityCard`, `ResultsPreview`), the real data model and real matching, with stubbed contexts and invented candidates. The operator's verdict, 2026-12-29: the defaults are the design to build.

## Rulings it follows (operator, 2026-12-28)

- Editing in one entity's opinions uses the app's normal input components, not the table's row.
- The live edit is a table of many questions. On a phone the quick results stand above it, one row by default. Dragging the panel down to one question is an option that may not be supported.
- When enough questions (50 or 80 %) share one side-by-side scale, its choice names stand once in a sticky row and those questions show the display-mode dots without names. Every other question type shows its choices.
- A comparison marks candidates by portrait or initials, coloured by party or by a colour scale in the order saved.

## Run

`./run.sh` installs and builds what is needed and opens the test bed on http://localhost:5199, updating as the sources change. It needs neither Docker nor Supabase.

To make the one-file page and check it:

    node ../../../node_modules/vite/bin/vite.js build -c $PWD/vite.config.mjs   # dist/index.html
    node checks.cjs phone; node checks.cjs desktop
    mkdir -p shots/w && node walk.cjs shots/w

`src/knobs.ts` lists every option.

## Found

- `QuestionChoices` serves the table unmodified: CSS on a wrapper makes the unpicked choices dots and hides the names visually, so keyboard and screen reader behaviour stay the app's. A production build needs this as a prop instead.
- The scale is found by equal choice names, not by question type, since a four-step and a five-step scale cannot share a row of names.
- 20 of 26 questions is 77 %, so a cutoff of 80 % turns the sticky names off for a set most people would call mostly agree/disagree.
- Rows of the comparison keep their place while the voter edits: the order is worked out again only when it is chosen or the candidates change.
- Listed choices take their candidates beside them in a parallel grid; a ranking and a number list them below.
- axe finds nothing in any view in light, nor in the results and comparison in dark; no option makes a 360 px page too wide. Not tried on a real phone or with a screen reader.
- The app's display dots are faint on white, which matters more once they are the only thing to press. The options have darker dots and open circles.

## Second round (operator, 2026-12-28)

- An answer in one entity's opinions opens for editing when it is tapped, with a tooltip saying so, and stays open until Done or until another question is opened. Nothing closes by itself, since each choice counts at once. Opening a question keeps it where it was on the screen while the one above it closes.
- The table draws every question type with the subtle dots: listed choices, boxes and the number scale too.
- Changed in the app itself, so that the test bed and the app share them: `NumberScaleInput` in display mode is a thin line with the answers drawn as picked choices, and `TopMatches`, taken out of `ResultsPreview`, slides a match in from the right edge when it enters and out over it when it leaves. It has a one-row layout.
- One row shows initials with nothing below them, or a portrait with initials below. The party below is an option.
- A tooltip never shows on a touch screen, so there the only hint that an answer can be tapped is the button's name for a screen reader.
- The generated component docs are to be made again before a pull request.
- For touch screens a pencil stands beside "You", or beside the notice that the voter has not answered. It is on by default on the coordinator's pick, not the operator's, and can be switched off.
- A ranking in the comparison has a column for each candidate, side by side, with the item cards of the app's ranking views; more than three scroll sideways on a phone with the rank numbers kept in view.
- The sticky names stand below the first question that uses them, where the names of its choices would be, and stick to the top once scrolled there (operator, 2026-12-28). In a comparison the candidates' marks come between the dots and the names. "Sticky, bottom" is unchanged.

## Comparison, one column each (operator, 2026-12-28)

- This is the default layout. "On the choices" stays as an option for now.
- A tap on a question, or on anyone's answer to it, opens it: every answer gets its name and the voter's input is shown below with its names. In the "On the choices" layout a tap on the question's text shows the names.
- A candidate's answer that is the voter's too has the primary colour, by item in a multiple choice and by place in a ranking. An ordinal answer that differs has a line to a ring where the voter stands. A number does not have the line.
- The voter's ranking is edited by a tap on any of its items. For the keyboard only the first is a button.
- The table scrolls sideways once a column would be narrower than 84 px (a fourth candidate at 390 px), with the voter's column in view, and the questions too on a wide screen. The row of candidates stands outside the part that scrolls and follows it by script, since it cannot stick to the page's top from inside.
- The voter can show the info questions, drawn with the app's `InfoAnswer`. Texts are cut at three lines; the rest opens in a popover.

## Sixth round (operator, 2026-12-29)

- His choices are the defaults: roomy spacing, the party in the one-row quick results, the panel drags down to one question, and the rest as before. A visit from before starts with them once.
- New options, off by default: the importance and delete buttons below the choices (below the names at the first question that has them), 48 px high; the question's text centred and bold; term definitions.
- A ranking has no Start over where a delete button is beside it, and that button then shows for an unfinished ranking too. `RankingInput` and `OpinionQuestionInput` got a prop for it. The contestant's question page has no delete button and keeps Start over. The voter's question page hides its delete button until the ranking is finished, so that has to change before Start over goes there.
- A text with terms cannot be a button, so in the comparison such a question has a button of its own for the keyboard, seen when focused.
- Fixed in the app: `Term` closed at the first tap on a touch screen, and its definition was cut in a scrolling panel.
- In one entity's opinions the row changes height smoothly between showing and editing. Delete and Done are the answering flow's buttons, in the places of its Delete and Next.
- `QuestionWeightInput` is one segmented control, 32 px high with a 44 px touch area, everywhere in the app.

## Seventh round (operator, 2026-12-29)

- In a comparison the delete and importance buttons show only at a question opened for editing, in both layouts. The first question of "On the choices", whose names stand below it, opens for that alone.
- New options, off by default: one base-300 line through all the dots of an ordinal answer, with the voter's place a small primary dot and no line between the two answers; and the basic information and the opinions both shown at first, each foldable by its heading, in place of the checkbox.

## Eighth round (operator, 2026-12-29)

- His second set of choices is the default: the buttons below the choices and larger, the question's text centred and bold, term definitions on. The line to the voter's answer and the checkbox for the basic information stay. A visit from before starts with them once.
- The questions stand under their categories, whose headings are base-300 rows that fold with a smooth change of height.
- A folded category gives the sticky names to the first question after it that uses them. The groups have no box of their own except while they move, because a sticky row cannot leave the box it is in.
- The compact importance button is not bold. An info button stands beside it where the question has info, and opens the app's own extended info in its drawer.
- In one entity's opinions the open question is shaded with base-300, Delete and Done are centred, and terms have their definitions.
- "On the choices": the voter's ranking is the first column of the candidates' table, and a press on it opens the input. On a side-by-side scale the candidates stand one below another from the line itself, and below the voter's dot where they agree. A press on a candidate's picture picks the choice under it.

### For the build

If this layout is built, its rows are not new components. They are the basic question components (`QuestionHeading`, `OpinionQuestionInput`, `QuestionWeightInput`, `QuestionActions`, `QuestionInfo`) with props for the compact form, and the entity's opinions use the same ones (operator, 2026-12-29).

- The questions of any of these views (the quick edit, the opinions, the comparison) are only those that apply to the election and the entity type in question (operator, 2026-12-29). In a comparison of entities from several elections or of several types, each has its own set.
- `QuestionChoices` and `NumberScaleInput` draw their `onShadedBg` form for base-200, though their docs say base-300: on base-300 a lighter ring shows around each choice. The test bed corrects it with a style; the components need it before an opened opinion can be base-300.

## Ninth round (operator, 2026-12-29)

- The inputs of an opened opinion are drawn for the shade. `QuestionWeightInput` got `onShadedBg` in the app for it. The pencil is hidden by default.
- In the columns a candidate's ordinal dot has the candidate's colour, and the primary colour where it is the voter's answer. A third option joins all the dots and lays a line in the candidate's colour, as thin as the one behind it, from the candidate's dot to the voter's small dot.
- The comparison has the category headings in every order. The order chosen applies inside each category, and pinned questions stand before the first. The basic information has the same heading.

## Tenth round (operator, 2026-12-29)

- The layout "Mixed" is the default here, and is what "On the choices" grew into: side-by-side scales, yes or no, lists of choices (one or several answers) and numbers have the candidates on the voter's own input. Rankings and the basic information are in columns. "One column each" stays as an option.
- In a list the inputs stand in the middle with their names to the right, and the candidates go from the input itself to the left, or from beside it where the voter picked it too. They overlap when there is no room.
- On the number line each candidate stands at their number with the voter's dot in front. Those who would cover each other stand one below another. The numbers are listed below in ascending order.
- "No answer" is at the right, before the pictures. Neighbouring columns with the same item at the same rank share a cell, but the voter's is kept apart when the page's shared columns are too narrow to all fit.
- The opinions have the category headings and the comparison's displays, by the same options, also while editing. The tooltip of the edit press stands in front of the question's text. `QuestionWeightInput` fills its segments with base-100 on a shade.
- The info button is before the importance.
- The basic information has one row of the candidates' pictures, which sticks to the top while that section is in view, in every layout.

### One component for the answers

`Answer.svelte` draws the answers in all three views. For the build these are props of `OpinionQuestionInput`, so that the answering flow, the quick edit, the opinions and the comparison share it (operator, 2026-12-29):

- `mode`: `answer` | `display`.
- `compare`: a list of `{ answer, avatar }`, or `{ answer, label, color }` without a picture. It replaces `otherAnswer` and `otherLabel`. The test bed passes the entity, from which the picture and the colour come.
- `variant`: `default` | `compact`. The compact form has smaller texts and dots, and leaves out the names of the choices unless asked for.

`QuestionChoices`, `NumberScaleInput` and `RankingCompare` would each draw their part of `compare`. `RankingCompare` then takes any number of columns.

### Start over (operator, 2026-12-29)

Start over goes from the ranking input in every context, the contestant's question page included, which replaces what the sixth round says of it. The work on the shared inputs does this and owns the ranking component; a delete button takes its place on both question pages. The `startOver` and `rankingStartOver` props of this branch are then dropped.

## Eleventh round (operator, 2026-12-29)

- One question component, `Question.svelte`, serves the results, the opinions and the comparison: the question's text, its pin, its answers and the voter's buttons. `AnswerTable.svelte` is the list of them in all three views, with the categories and the sticky names.
- The question's text is 17 px and bold everywhere. The pin ("Keep first") is in every view, and a centred text has the pin's width of room on its other side too. The pinned questions are the same in all views, and stand first also without categories.
- The opinions have the same lines between the questions. The names of the common choices stand below the first question that uses them, then stick below the candidate's card. An opened question has its own names.

For the build, `variant` belongs to the question component too: the default form has the answering flow's importance, Delete and Done, and one question open at a time; the compact form has the small buttons. This replaces the separate rows that the phases of the quick edit, the opinions and the comparison would each have made.

## Twelfth round (operator, 2026-12-29)

- The comparison is edited as the opinions are: a press on the answers opens the question on the shade, with the importance, Delete and Done, one question at a time. So the comparison uses the `default` form of the question component, and only the quick edit the `compact` one. Its choices and texts are small when several candidates are shown.
- An opened question has a "Read more" button between Delete and Done where it has info, in the opinions too.
- A candidate's comment stands below the answers in the opinions, in the app's `QuestionOpenAnswer`.
- In the comparison a picture has a small dot in the primary colour outside its top right when that candidate has a comment, or the answer has it where the pictures are not beside it. A low-key button below the answers, with the same dot before it ("Show 2 comments"), shows them all, each in a box with its writer's small picture (the name is for screen readers only). Options: always shown, or hidden.
- The list of comments opens and closes smoothly as a whole. The transition is on the list, so the boxes in it need none.
- At the first question the comments stand after the shared names, so that the names stay by its dots.

For the build: `EntityOpinions` shows a comment only where the question's `allowOpen` is not `false`, and the comparison must do the same. The button's text needs a plural in every language.

## Thirteenth round (operator, 2026-12-29), on the built app

On the pictures of the bookmarks and the comparison:

- The header and the menu use the stacked bookmarks icon; a card's toggle keeps the single one. The compare button uses the balance icon.
- The gap between two answers on a scale is the same as beside the voter's answer.
- While a question is edited in the comparison, the others' answers and comments are hidden. One entity's opinions keep that entity's answer in view.
- Unranked choices are not listed, and rank numbers stand only at the left, in Basic information too.
- `gap-sm` between a picture and the name under Basic information.
- The compared entities are chosen from entity cards, aligned to the left in a centred block, with the checkboxes outside at the left and the answer picture between the portrait and the name.
- With several elections the comparison has its own election selector; it does not change the results' election.
- Little or no gap between the match score and the bookmark button.
- "Your earlier answers are in use" is a dialog on app load, with the icon of the question whether to save. The elections and the constituency are saved with the answers. `Modal` takes an `emoji` for the icon.
