# Phase 367: test candidates and parties

Status: built 2027-01-02. Source: spike 058, `BUILD-OUTLINE.md` step 8, the operator's asks of 2027-01-01 11:28Z and 11:46Z, and his choice of 12:11Z ("Open source, sold through plans").

## Built

1. Migration `00119_test_contestants.sql`: `is_test` on `organizations`, `candidates` and `nominations`; `536-test-contestants.sql` with `private.entity_is_test`, the triggers `test_mark_guard` and `nomination_test_mark`, `admin_add_test_contestants` and `admin_remove_test_contestants`. Refusals `OV029` (a nomination under a parent of the other mark) and `OV030` (more than 300 test rows).
2. Test rows are public nowhere: `private.entity_has_confirmed_nomination` and `private.nomination_entities_confirmed` skip test nominations, so no policy and no storage function changed and a voter's read costs no extra lookup. `get_nominations` returns test nominations only while the project is not open for voters.
3. Left out of: the contestants a plan counts (`private.contestants_held`), the questions' answer counts, the official-list comparison and its name matching, and the parties a real contestant is offered (`get_nomination_parent_options`); a test contestant is offered only test parties.
4. Frontend: `lib/admin/testContestants` invents them from the project's elections, constituencies and published questions; writer methods `listTestContestants`, `addTestContestants`, `removeTestContestants`; Commands `addTestContestants`, `addTestContestant`, `removeTestContestants`; the page `/admin/try` (`ROUTE.AdminAppTryApps`, Tools) with the Voter App box (open, add many) and the Contestant App box (add one at a chosen level), the list with "Open in the Contestant App" (acting as) and "Remove all"; the hand-marked step `try` in getting started. Messages `adminApp.tryApps`, seven languages.

## My choices

- Test and real contestants never stand under each other: stricter than the spike, which only kept test parties out of real contestants' suggestions.
- Pending tasks and name matching are not filtered: a test candidate's requests show there, so that flow can be tried too.
- No portraits or logos on test contestants, and no Test badge in the candidate and party lists (the list function is unchanged).
- The Contestant App is opened as a test contestant by acting as it. A test account of its own (`by: 'testAccount'`, an `.invalid` address, the helper the sign-in-protection work skips) comes with the preview links in phase 368, with the plan feature keyword for both.
- The cap of 300 is the same for everyone.

## Checks

- pgTAP: `99zs-test-contestants` 24, whole suite 6,683 passed; migrations frozen; schema equivalence EQUAL; types regenerated.
- Unit: generator 8, writer 4, server part 6, page 4, and the getting-started tests with the new step.
- Browser: throwaway spec in `admin-contestants` (add many, add one, open the Contestant App as a test candidate, the step, remove all).
