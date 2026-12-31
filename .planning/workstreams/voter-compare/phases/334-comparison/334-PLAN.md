---
phase: 334-comparison
type: execute
depends_on: [331, 333]
autonomous: true
requirements: [COMP-01, COMP-02, COMP-03, COMP-04, COMP-05]
---

# Phase 334: Comparison

One plan for the phase. The design is spike 048's, in the "Mixed" layout.

## Decisions

- **D-01** `(located)/bookmarks/compare`, reached by a button on the page of bookmarks once two of one type in one election are bookmarked, and gated on `bookmarks.comparison`. Only bookmarked entities are compared.
- **D-02** One group (an election and an entity type) is compared at a time, chosen as in the results: the election in an accordion, the type in tabs. Each group has its own questions.
- **D-03** All of a group are compared at first. A checkbox leaves an entity out, which keeps its bookmark. This replaces the test bed's removal, which would drop the bookmark.
- **D-04** The questions are `OpinionQuestionList` in the `default` form, so editing, pins, shared names and categories are those of an entity's opinions.
- **D-05** `RankingCompare` takes any number of rankings. With several others the voter's is first, the headings are markers, and it scrolls sideways when the columns are under 84 px. The rankings stay above the input while the voter ranks. It does not wait for `claude/project-thread-3ad0ip`, which does not touch this component.
- **D-06** Comments: a dot on the marker and a button below the answers. They show only where the question allows open answers.
- **D-07** Who has not answered is told below each question.
- **D-08** Orders: as in the questions (the default), where the entities differ the most, furthest from the voter, most important. The distances are the matching algorithm's own, with the project's metric. An order holds within the categories, and is worked out anew only when it is chosen or the entities change.
- **D-09** Basic information has rows for the party or alliance, the election symbol and the info questions that any of them has answered. A long answer is cut to three lines, and the rest opens in the app's drawer rather than in the test bed's popover.
- **D-10** No new analytics event: the page view tells that the comparison is used.
