/**
 * axe accessibility smoke — the CANDIDATE half of the two-file scan family.
 *
 * Scans twenty-five surfaces in both themes (50 scans), over the SHARED scan core in `tests/tests/utils/axeScan.ts`: the ten candidate `(protected)` surfaces a user who has accepted the terms of use reaches, two of them the ranking question's page and the preview's opinions tab, the profile with a question's translations shown, with its picture opened large and with its picture in the image editor, the logout modal in its unsaved-changes state over the profile, which holds an unsaved draft, and over a question page, which holds a selection outside its limits, the password-reset page as that user is shown it, the terms-of-use view a user who has not accepted is shown in their place, the profile selection screen and the open menu of a user who edits several entities, that menu over the home of the organization the user edits with the reason its closed preview shows, that organization's profile with its logo in the image editor and its background taken away, the view a user with nothing to edit is shown, the set-password view a user whose account has no password is shown, as it opens and with its confirmation in error, and the confirm page a mailed link opens, as the base candidate's signed-in browser is shown it for another address's link. The voter half is `a11y-smoke.spec.ts` in this same directory; neither file declares a gate of its own, so the two halves differ only in their route tables.
 *
 * Runs AUTHENTICATED: the `contestant-a11y-scan` project supplies the stored candidate session (`STORAGE_STATE`, written by `auth-setup`) as its `storageState`, which is what makes `(protected)` reachable at all. That is the one structural difference from the voter half, and it is why this is a separate FILE rather than more entries in the voter table: a Playwright project selects by directory and filename, so a family that needs its own `storageState` and its own dependency edges needs its own file to match on.
 *
 * The terms-of-use view is scanned under a SECOND stored session, `TERMS_PENDING_STORAGE_STATE`, which `auth-setup` also writes: the session of a user who has not accepted. One `describe` at the foot of this file swaps it in with `test.use`; the project's own `storageState` is unchanged.
 *
 * Two more stored sessions, both written by `data-setup-entity-selection` and both READ-ONLY for the run, are swapped in the same way, each by its own `describe`: `MULTI_ENTITY_STORAGE_STATE`, the session of a user who edits two candidates and an organization, for the profile selection screen, for the menu of the entity homes that user reaches and for the image editor over the organization's logo; and `NO_ENTITY_STORAGE_STATE`, the session of a user who edits nothing, for the "nothing to edit" view. No scan under either accepts, saves, changes a grant or signs out.
 *
 * Three tests under the project's own session, and one under the last session below, are not scans. One opens the first category expander of the questions list and closes and reopens it with Enter and Space, asserting the disclosure button's `aria-expanded` and the content its `aria-controls` names; it toggles only disclosure state, which is not persisted. The other measures the edge of a profile field against the unshaded page in both themes, which axe does not check. The third measures the placeholder of the questions list's compact open-answer field against its fill in both themes, which axe does not check either; the one under the last session measures the password field's placeholder, its only visible label, in the same way.
 *
 * The two unsaved-changes scans never save and never press the modal's Log out: what they leave unsaved lives only in the test's browser context, the page's clock is held still so the modal's count never ends, the sign-out request is answered with a failure by a page route before the press, and the two cookies of the count are removed from the context as soon as the modal opens, so the server's request hook never finds a count whose deadline the browser has dropped, however long the scan takes. The project's stored session is never signed out.
 *
 * The confirm page belongs to neither app, so its scan is declared through `declareEntryScans` of `tests/tests/utils/entryAxeScan.ts`, whose reach proof is a marker and the page's own address, rather than through `declareScans`, whose proof requires an address inside the Contestant App. It runs under the project's own session, the base candidate's, and opens a link mailed to a user its `describe` creates under its own address prefix; the link is never confirmed, and the `describe` removes the user and the user's invitation.
 *
 * A fifth stored session, `PASSWORDLESS_STORAGE_STATE`, written by `data-setup-passwordless-session` and READ-ONLY for the run, is swapped in by the last `describe`: the session of a user who signed in through a mailed link and has never set a password, for the set-password view. The account was made by the application's own link request, never registered with a password, so the view scanned is the one such a user meets. No scan under it saves a password or signs out.
 *
 * ## The reach proof
 *
 * The auth fixture reporting success is not evidence of reach, so every scan takes its own: `assertContestantReach` reads the SETTLED URL, asserts it is inside the contestant application and is not the login route, and asserts a per-entry marker that only the authenticated surface renders. It attaches both to the test's own output, so the evidence lives in the run rather than in a summary.
 *
 * It runs inside every entry's `settle`, i.e. BEFORE the scan — a silently-redirected scan therefore fails by name instead of reporting a confident zero about a login page. `toScanEntry` composes it onto every entry at the runner, so an entry physically cannot be added without it.
 *
 * The reach proof and `declareScans`, which declares an entry's light scan and its dark twin, are in `tests/tests/utils/contestantAxeScan.ts`, and `toScanEntry` and the declaration of the twin, which every family of scans shares, in `tests/tests/utils/themedAxeScans.ts`. They are the same functions for every spec that scans a surface of the Contestant App; this file holds its entry tables and the sessions they run under.
 *
 * ============================================================================
 * PARITY WITH THE VOTER HALF
 * ============================================================================
 *
 * ## Identical by construction
 *
 * Not "equivalent", not "kept in sync" — literally the same functions, imported from `tests/tests/utils/axeScan.ts` by both this file and `a11y-smoke.spec.ts`:
 *
 * | what | symbol |
 * |---|---|
 * | the WCAG 2.1 AA tag set | `WCAG_TAGS` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) |
 * | the per-rule regression trio | `assertAxeGates` — `aria-required-parent`, `list`, `button-name`, each asserted at 0 |
 * | the global zero-violation gate | `assertAxeGates` — `expect(results.violations).toHaveLength(0)` |
 * | the animation settle before the scan | `awaitAnimationsSettled` |
 * | the REQUIRED data-driven content anchor | `AxeRouteBase.contentTestId`, a required field |
 * | the one scan body | `assertAxeScan` — settle → anchor → settle animations → raw-key verdict → axe → gates |
 * | the raw-i18n-key gate | `collectRawI18nKeyFindings`, reported by `assertAxeScan` |
 *
 * `assertAxeGates` takes no per-surface parameter that could relax it, and this file declares no violation assertion of its own. So the parity is checkable by reading the symbols listed above against the ones `a11y-smoke.spec.ts` pulls from the same module — there is no second copy of a gate that could drift, and any future difference between the two halves can only be a difference in their ROUTE TABLES.
 *
 * ## Divergences, each with its reason
 *
 * 1. **These scans carry a stored candidate session; the voter scans run with an
 *    empty storage state.** Not a choice: every scanned surface sits behind `(protected)/+layout.server.ts`'s `redirect(307, ContestantAppLogin)`. This is also the only reason the two halves need separate projects at all.
 * 2. **The dark-theme guard runs on ALL TWENTY-FIVE dark twins here, the confirm page's in its
 *    form without the layout's chrome; on the voter side it runs only on the fixture-driven ones.** A deliberate strictness INCREASE, not a mismatch. The voter raw twins emulate dark before their own `goto`, so there is no walked-in-light document to strand; here the context is born dark and every twin is checked anyway. Cost: one probe-node read per scan.
 * 3. **`cand-preview` anchors on the entity-details article, not on
 *    `contestant-preview-container` — the testid the visual baselines use.**
 *    MEASURED: the container wraps the loading, error and success branches of the same template, so it resolves while `<Loading>` is still inside it (anchorText "Loading…", no h1). It is a fake settle. A screenshot of a spinner fails; a scan of one passes, which is why the visual suite can use the container and this one cannot.
 * 4. **`contestant-nav-menu` opens the drawer through `navMenu.fixture`, never a
 *    click.** MEASURED: a bare `nav-menu-toggle` click is a no-op at 1280×720 AND 390×844, on the contestant app AND the voter app — `aria-expanded` stays `"false"` and `nav-menu` stays `display: none`, sampled at 0/30/80/150/400/1200 ms. It is the documented SSR→hydration gap; the fixture owns the retry.
 * 5. **axe's `incomplete` ("needs review") results are outside the gate.** This
 *    is a SHARED posture rather than a divergence — the voter gate asserts only on `violations` too — but it is recorded because a measurement of the 14 scans under the base candidate's session found **72** such nodes, all `color-contrast`, all on `<span class="uc-first">` inside a button label or on a `!bg-transparent` `<select>`. The already-green voter surfaces produce the same class (voter-home 3, voter-elections 1). A reader who finds the 72 deserves to know they were seen and left out deliberately, and that gating them on this half alone would be the actual parity break.
 *
 * ## Known gaps — recorded as unknowns, never as zeros
 *
 * The zero above covers ten surfaces and the password-reset page in the state the base candidate's user puts them in, that user's profile with a question's translations shown, with a chosen picture opened large and with it in the image editor, the logout modal's unsaved-changes state over that user's profile and one question page, the terms-of-use view as a user who has not accepted meets it, the profile selection screen, the open menu and the image editor over an organization's logo as a user who edits three entities meets them, the "nothing to edit" view as a user with no grant meets it, the set-password view as a user with no password meets it, and the confirm page with its signed-in notice as the base candidate's browser meets it.
 * These are NOT covered, and none of them is claimed to be 0.
 *
 * ### Reachable-but-not-scanned STATES of routes that are otherwise scanned
 *
 * | state | why not reached with these identities/this dataset | the lever that would reach it |
 * |---|---|---|
 * | the "not editable" note with its answers-locked sentence (`contestant-answers-locked-warning`) on the home, the questions list and a question page | an `app_settings` scenario owned by the `perm-answers-locked` chain | none for the component: the same note in the same slot is scanned with this sentence on a profile by `org-profile-answers-locked` in `specs/perm/perm-organization-editing.spec.ts`, and with its nominations-locked sentence on the nominations view by `no-nomination-nominations-locked` and `nominated-nominations-pending-locked` in `specs/perm/perm-unnominated-entities.spec.ts`; these three pages add no markup to it |
 * | error paths — portrait-upload error (the shared `input-error` node inside `profile-image-upload`), preview `notFound`, the message of a failed sign-out (`common.logoutFailed`) | failure paths, not states of a successful load | out of scope for a route-family scan; would need fault injection |
 * | the selection screen listing one entity type (no group headings) | the multi-entity user edits both types, so both groups and their headings render | a second identity with several entities of one type |
 * | the open menu over an organization's pages | every entity page scanned here is a candidate's: the project's user edits one candidate, and `contestant-nav-menu-switch` picks the first card, a candidate | an entry that picks the organization's card |
 *
 * The prompt `PreventNavigation` raises when a page with unsaved changes is left — on the profile, a question page and the nomination details — is the browser's own `window.confirm`. It is outside the document, so no axe scan can reach it: that is a stated limit, and its behaviour is asserted by the profile's leave-through-menu test in `specs/perm/perm-organization-editing.spec.ts`, the question page's prompt test in `specs/contestant/contestant-entity-selection.spec.ts` and the `leave:` tests of the nominations editor in `specs/perm/perm-contestant-nominations/save-and-leave.spec.ts`. The DOM modal those unsaved changes raise is the logout modal in its unsaved-changes state, which consults the same guard registry: it is scanned here over the profile and a question page, and by `nomination-details-unsaved-logout` in `specs/perm/perm-contestant-nominations/scans.spec.ts` over the nomination-details editor.
 *
 * An organization's profile and preview are scanned by `specs/perm/perm-organization-editing.spec.ts`, on that spec's own dataset and under its own sessions, through the same helpers and the same gate. The home, the nominations view and the open menu of a candidate with no nomination, the home of one with a nomination and something left to do, the logout dialog that home opens, the questions list's intro of one that has answered nothing, and the nominations view while nominations are locked are scanned in the same way by `specs/perm/perm-unnominated-entities.spec.ts`: no identity of `e2e/base` lacks a nomination, and this project runs before any setting is changed.
 *
 * ### Candidate routes OUTSIDE the `(protected)` family — not scanned by this file
 *
 * The password-reset page is outside the family and is scanned here, because it needs a session. The others need none: `login`, `login/email`, `email-sent`, `help`, `privacy`, `forgot-password`, `register`, `register/code/email`, `register/code/sign-in` and `register/identity-provider/error`. This file runs under a stored session and scans none of them. `specs/contestant/contestant-entry-scan.spec.ts` scans the login, sign-in, registration, code, "email sent", forgot-password, help, privacy and identity-provider error screens with no session, and `specs/perm/perm-closed-project.spec.ts` scans the login page and the registration page of a closed project. The privacy page is scanned in the base dataset's state, which configures no analytics, so its usage-data section and its consent control (`DataConsent`) are not rendered there and are not covered; neither page is scanned under a session.
 *
 * ### The four stated limits of the zero itself
 *
 * 1. **One operating system.** Measured on macOS against local Chromium. CI runs
 *    an ubuntu runner. Colour values are computed rather than rendered so contrast should transfer; layout-dependent rules were not re-observed there.
 * 2. **One contention profile.** The measurement was taken inside the real
 *    suite, which covers the recorded run but not every future scheduling shape — scan-timing pressure is exactly what produced phantom `color-contrast` failures on the voter side (see `awaitAnimationsSettled`).
 * 3. **One identity per surface, on one dataset.** The user of CA-AA-1 for the ten surfaces, the unsaved-changes logout modal over two of them and the password-reset page, a user with no terms-of-use acceptance for the terms-of-use view, a user who edits two candidates and an organization for the selection screen, its menu and the image editor over a logo, a user with no grant for the "nothing to edit" view, and a user with no password and a project-scope grant for the set-password view, all on `e2e/base`. Every state in the table above is unmeasured.
 * 4. **One viewport.** 1280×720 (`devices['Desktop Chrome']`), matching the voter
 *    family. Mobile candidate layouts are not scanned — nor are mobile voter ones.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { COOKIE } from '../../../../apps/frontend/src/lib/cookies/index';
import { createAuthConfirmPage } from '../../fixtures/contestant/authConfirmPage.fixture';
import { createContestantHomePage } from '../../fixtures/contestant/contestantHomePage.fixture';
import { createContestantPasswordResetPage } from '../../fixtures/contestant/contestantPasswordResetPage.fixture';
import { createContestantPasswordSetter } from '../../fixtures/contestant/contestantPasswordSetter.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createContestantQuestionPage } from '../../fixtures/contestant/contestantQuestionPage.fixture';
import { createContestantQuestionsOverviewPage } from '../../fixtures/contestant/contestantQuestionsOverviewPage.fixture';
import { createContestantSetPasswordGate } from '../../fixtures/contestant/contestantSetPasswordGate.fixture';
import { createContestantTermsOfUsePage } from '../../fixtures/contestant/contestantTermsOfUsePage.fixture';
import { createHeaderLogout } from '../../fixtures/shared/headerLogout.fixture';
import { createInvitationFlow } from '../../fixtures/shared/invitationFlow.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { expectOpensSupportForm } from '../../fixtures/support/supportForm.fixture';
import { TAB_LABELS } from '../../fixtures/voter/entityDetails.fixture';
import { serverAnswersTimeout, TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { declareScans } from '../../utils/contestantAxeScan';
import { contestantHomeUrlRe, contestantUrlRe } from '../../utils/contestantEntityUrl';
import { declareEntryScans } from '../../utils/entryAxeScan';
import { CONTESTANT_A11Y_SCAN_ADDRESS_PREFIX } from '../../utils/invitationConstants';
import {
  measureContrastInSchemes,
  measureControlBoundaryContrast,
  measurePlaceholderContrast,
  NON_TEXT_CONTRAST_MINIMUM,
  TEXT_CONTRAST_MINIMUM
} from '../../utils/nonTextContrast';
import {
  MULTI_ENTITY_STORAGE_STATE,
  NO_ENTITY_STORAGE_STATE,
  PASSWORDLESS_STORAGE_STATE,
  TERMS_PENDING_STORAGE_STATE,
  TEST_CANDIDATE_EMAIL,
  TEST_PASSWORDLESS_EMAIL
} from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';
import type { HeaderLogoutFixture } from '../../fixtures/shared/headerLogout.fixture';
import type { ContestantAxeRoute } from '../../utils/contestantAxeScan';
import type { EntryAxeRoute } from '../../utils/entryAxeScan';

/** An info question of the base candidate that is free text and can be edited, by its displayed label. */
const PROFILE_LINK_QUESTION_LABEL = /\[qu-info-text-link\]/;

/** The displayed label of the base dataset's multiple-text info question, whose texts are multilingual. */
const PROFILE_MULTIPLE_TEXT_QUESTION_LABEL = /\[qu-info-multipleText\]/;

/** An image the image field accepts. */
const PORTRAIT_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/assets/test-poster.jpg');

/** The opinion question that takes exactly one of its checkboxes, which the base candidate has answered with one, by its displayed label. Checking a second puts the selection outside its limits, which is never stored. */
const EXACT_ONE_CHOICE_QUESTION_LABEL = /\[qu-opin-base-8-multichoice-exact\]/;

/** A value of that question other than the one the base candidate has stored. */
const UNSAVED_PROFILE_LINK = 'https://example.com/an-unsaved-link';

const CONTESTANT_AXE_ROUTES: ReadonlyArray<ContestantAxeRoute> = [
  {
    // Anchor on the home status message, NOT on the page frame: its content is computed from the candidate's completion state, so it exists only once the candidate's own answers have loaded. A frame-level anchor would resolve while the layout's data promises were still pending.
    // Marker: the logout button, which the app renders only for a live session.
    // State: the home of an entity whose every task is complete. The main action leads to the preview only then, so the reach fails when the dataset's candidate is left with something to do, in place of scanning another home.
    name: 'cand-home',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.contestant.home.statusMessage,
    postLoginTestId: testIds.contestant.home.logout,
    reach: async (page) => {
      // reason: after a cold document load the main action names its next step only once three server answers have come in a row, the page, the candidate's questions and the candidate's answers, so the wait has the budget of that chain.
      await createContestantHomePage(page).expectNextStep('preview', { timeout: serverAnswersTimeout(3) });
    }
  },
  {
    // The nominations view with the candidate's one nomination: a confirmed card that holds every row a card can hold, while nominations can be edited.
    // Anchor on the card, which the view renders only for a list the server returned.
    // Marker: the view's container, which the protected nominations route alone renders.
    // The reach reads the container's three state attributes and the card's own, so a card without its parent or its symbol row, an unconfirmed card, a locked view and a view that offers no entry to the editor each fail here. The main button says what it does only once the entity's tasks are known in the browser, which is also when the view's shaded background is in place; it returns to the home, because this candidate has no task left to continue to.
    name: 'cand-nominations',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominations.card,
    postLoginTestId: testIds.contestant.nominations.page,
    reach: async (page) => {
      const view = page.getByTestId(testIds.contestant.nominations.page);
      await expect(view).toHaveAttribute('data-nominations-state', 'listed', { timeout: TIMEOUTS.slowPage });
      await expect(view).toHaveAttribute('data-nominations-locked', 'false');
      await expect(view).toHaveAttribute('data-nominations-editable', 'true');
      const card = view.getByTestId(testIds.contestant.nominations.card);
      await expect(card).toHaveCount(1);
      await expect(card).toHaveAttribute('data-confirmed', 'true');
      await expect(card.getByTestId(testIds.contestant.nominations.parent)).toBeVisible();
      await expect(card.getByTestId(testIds.contestant.nominations.electionSymbol)).toBeVisible();
      await expect(view.getByTestId(testIds.contestant.nominations.continue)).toHaveAttribute('data-action', 'return', {
        timeout: TIMEOUTS.slowPage
      });
    }
  },
  {
    // Anchor on a profile info item — one per editable info question, several in the base dataset — rather than on the profile heading, which renders from a static i18n title before any of the candidate's own data mounts.
    // Marker: the identity section, which the protected profile alone renders.
    // State: the base candidate is confirmed, so its name is locked and the sentence saying so carries the control that opens the support form, which is opened and closed again before the scan.
    name: 'cand-profile',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.contestant.profile.infoItem,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      const identity = page.getByTestId(testIds.contestant.profile.identity);
      await expect(identity).toHaveAttribute('data-name-state', 'locked-confirmed', { timeout: TIMEOUTS.slowPage });
      const note = identity.getByTestId(testIds.contestant.profile.nameNote);
      await expect(note.getByRole('link')).toHaveCount(0);
      const supportControl = note.getByRole('button', { name: 'contact support', exact: true });
      await expect(supportControl).toHaveCount(1);
      // The control is server-rendered without its handler, so a press before hydration opens nothing.
      await waitForNavigationFocusReset(page);
      await expectOpensSupportForm(page, supportControl);
    }
  },
  {
    // The same profile with every language's fields of the multiple-text question shown, each with its language label inside it.
    name: 'cand-profile-translations',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.contestant.profile.infoItem,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      await waitForNavigationFocusReset(page);
      await createContestantProfilePage(page).openQuestionTranslations(PROFILE_MULTIPLE_TEXT_QUESTION_LABEL);
    }
  },
  {
    // The same profile with a picture chosen but not saved, opened large in its dialog.
    name: 'cand-profile-image-open',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.contestant.profile.infoItem,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      await waitForNavigationFocusReset(page);
      const profilePage = createContestantProfilePage(page);
      await profilePage.uploadPortrait({ path: PORTRAIT_PATH });
      await profilePage.openImageLarge();
    }
  },
  {
    // The same profile with a picture chosen but not saved, open in the image editor, which offers a portrait no background tools.
    name: 'cand-profile-image-editor',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.contestant.profile.infoItem,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      await waitForNavigationFocusReset(page);
      const profilePage = createContestantProfilePage(page);
      await profilePage.uploadPortrait({ path: PORTRAIT_PATH });
      await profilePage.openImageEditor();
    }
  },
  {
    // Anchor on a question CARD, and expand every category expander first.
    // This is not a convenience: `Expander` renders its body only when open and `defaultExpanded` is true only for categories with unanswered questions, so on a complete candidate every card is ABSENT FROM THE DOM until expanded.
    // Anchoring on the list wrapper instead would resolve against an accordion of collapsed headers and scan a surface with no cards in it.
    // Marker: the list wrapper itself, which the protected route alone renders.
    name: 'cand-questions',
    fixture: 'raw',
    routeId: 'ContestantAppQuestions',
    contentTestId: testIds.contestant.questions.card,
    postLoginTestId: testIds.contestant.questions.list,
    reach: async (page) => {
      await page
        .getByTestId(testIds.contestant.questions.list)
        .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
      await expandEveryCategory(page);
    }
  },
  {
    // Reached by WALKING the expanded overview through the questions-overview fixture, never by a constructed URL: `/contestant/questions/[questionId]` carries the internal database id, and the suite knows candidates and questions by seed `external_id` only — there is no fixture that could build this path. The fixture's `goToQuestion` owns the expand-all-then-click walk.
    // Anchor on a question choice, which exists only once the question's input has mounted; the question heading renders from the loader before it.
    // Marker: the save button, which only the editing (authenticated) view has.
    name: 'cand-question',
    fixture: 'raw',
    routeId: 'ContestantAppQuestions',
    contentTestId: testIds.voter.questions.answerOption,
    postLoginTestId: testIds.contestant.questions.saveButton,
    reach: async (page) => {
      await page
        .getByTestId(testIds.contestant.questions.list)
        .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
      await createContestantQuestionsOverviewPage(page).goToQuestion(0);
      await page.waitForURL(contestantUrlRe('/questions', 'child'), { timeout: TIMEOUTS.slowPage });
    }
  },
  {
    // The ranking input on the base dataset's ranking question, reached by its label through the overview as on `cand-question`.
    // Anchor on the ranked list, which the input renders only once the candidate's stored ranking has loaded into it.
    // Marker: the save button, as on `cand-question`.
    // State: CA-AA-1's stored partial ranking, A then B, with the other two choices in the pool, so the ranked rows' move and remove controls, the pool and the status line are scanned together. Nothing is changed or saved.
    name: 'cand-question-ranking',
    fixture: 'raw',
    routeId: 'ContestantAppQuestions',
    contentTestId: testIds.shared.ranking.list,
    postLoginTestId: testIds.contestant.questions.saveButton,
    reach: async (page) => {
      await page
        .getByTestId(testIds.contestant.questions.list)
        .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
      await createContestantQuestionsOverviewPage(page).goToQuestion(/\[qu-opin-base-9-ranking\]/);
      await page.waitForURL(contestantUrlRe('/questions', 'child'), { timeout: TIMEOUTS.slowPage });
      await expect(page.getByTestId(testIds.shared.ranking.rankedLabel)).toHaveText(
        ['Rank option A', 'Rank option B'],
        {
          timeout: TIMEOUTS.slowPage
        }
      );
    }
  },
  {
    // State: the logout modal in its unsaved-changes state over the profile, after an info question was changed and left, so the page holds an unsaved draft; the base candidate has no task left, so the modal says only that the changes will be lost.
    // The dialog carries no test id, so the anchor is the header's Log out under it, and the reach's last steps wait for the dialog to be open and read what it says; the scan reads the document with the dialog in it.
    // Marker: the identity section, which the protected profile alone renders.
    // `openUnsavedLogoutModal` keeps the session every scan of this project reads from being signed out by the modal's count, by the server's request hook or by a press that logs out at once, as it does when no unsaved change is registered; that press fails the reach at the dialog.
    // Nothing is saved: the draft lives only in this test's browser context.
    name: 'cand-profile-unsaved-logout',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.shared.header.logout,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      const profilePage = createContestantProfilePage(page);
      await profilePage.open();
      const headerLogout = createHeaderLogout(page);
      await profilePage.commitQuestion(PROFILE_LINK_QUESTION_LABEL, UNSAVED_PROFILE_LINK);
      await openUnsavedLogoutModal(page, headerLogout);
    }
  },
  {
    // State: the logout modal in its unsaved-changes state over a question page, after a second choice was checked on the multiple-choice question that takes exactly one, so the page holds a selection outside its limits; such a selection is never stored, so the shared candidate is not written. The base candidate has no task left, so the modal says only that the changes will be lost.
    // The dialog carries no test id, so the anchor is the header's Log out under it, as on `cand-profile-unsaved-logout`.
    // Marker: the save button, as on `cand-question`.
    // The modal is opened through `openUnsavedLogoutModal`, for the reasons given at `cand-profile-unsaved-logout`. Nothing is saved.
    name: 'cand-question-unsaved-logout',
    fixture: 'raw',
    routeId: 'ContestantAppQuestions',
    contentTestId: testIds.shared.header.logout,
    postLoginTestId: testIds.contestant.questions.saveButton,
    reach: async (page) => {
      await page
        .getByTestId(testIds.contestant.questions.list)
        .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
      await createContestantQuestionsOverviewPage(page).goToQuestion(EXACT_ONE_CHOICE_QUESTION_LABEL);
      await page.waitForURL(contestantUrlRe('/questions', 'child'), { timeout: TIMEOUTS.slowPage });
      const questionPage = createContestantQuestionPage(page);
      const headerLogout = createHeaderLogout(page);
      await questionPage.selectOtherChoice();
      await openUnsavedLogoutModal(page, headerLogout);
    }
  },
  {
    // Anchor on the rendered entity-details article, NOT on `contestant-preview-container`. MEASURED: the preview template wraps its loading, error and success branches in that one container, so the container testid resolves while `<Loading>` is still inside it (anchorText "Loading…", no h1) and the scan reads a spinner. The article renders only on the success branch of the same template, so it is the anchor that means what the container appears to mean. The visual baselines' use of the container is not a precedent here — a screenshot of a spinner fails, a scan of one passes.
    // Marker: the container, which is a fine IDENTITY proof (the protected preview route is the only thing that renders it) even though it is a bad ANCHOR.
    name: 'cand-preview',
    fixture: 'raw',
    routeId: 'ContestantAppPreview',
    contentTestId: testIds.voter.results.entityDetails,
    postLoginTestId: testIds.contestant.preview.container
  },
  {
    // The preview's opinions tab, where the ranking question is the candidate's own ranking as an ordered list, with no voter side to compare it with.
    // Anchor on that list, which the tab mounts only once it is selected and the candidate's answers have loaded; the reach selects the tab once the entity-details article has rendered, for the reason given at `cand-preview`.
    // Marker: the container, as on `cand-preview`.
    name: 'cand-preview-opinions',
    fixture: 'raw',
    routeId: 'ContestantAppPreview',
    contentTestId: testIds.shared.ranking.display,
    postLoginTestId: testIds.contestant.preview.container,
    reach: async (page) => {
      const container = page.getByTestId(testIds.contestant.preview.container);
      await container
        .getByTestId(testIds.voter.results.entityDetails)
        .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
      await container.getByRole('tab', { name: TAB_LABELS.opinions }).click();
    }
  },
  {
    // Anchor on the new-password field: the settings form's inputs mount with the user's own settings data, while the "Settings" heading is a static i18n title that renders before it. The page sits at the app's root and names no entity.
    // `newPassword` is rendered by the same form template, in the same section, on the same load, so it has the mounts-with-data property the line above relies on. The anchor is load-bearing: without it the scan would run against the static heading.
    // Marker: the update-password submit, which only the authenticated form has.
    name: 'cand-settings',
    fixture: 'raw',
    routeId: 'ContestantAppSettings',
    contentTestId: testIds.contestant.settings.newPassword,
    postLoginTestId: testIds.contestant.settings.updateButton
  },
  {
    // The nav drawer, opened over the candidate home route THROUGH THE FIXTURE.
    // A bare `getByTestId('nav-menu-toggle').click()` is a measured NO-OP at both 1280×720 and 390×844, on both halves of the app: the toggle is server-rendered before its `onclick` is hydrated, so a click inside that gap does nothing and `nav-menu` stays hidden (sampled at 0/30/80/150/400/1200 ms — it never opens). The fixture wraps click-and-assert in a retrying block and owns that race, as it does for two journeys. Anchor on a nav menu item, which exists only once the drawer is actually open.
    // Marker: the candidate settings nav item, rendered by ContestantNav — the authenticated app's own navigation, not the public header.
    name: 'contestant-nav-menu',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.shared.navigation.menuItem,
    postLoginTestId: testIds.contestant.nav.settings,
    reach: async (page) => {
      await page
        .getByTestId(testIds.contestant.home.statusMessage)
        .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
      await createNavMenu(page).openMobileNav();
    }
  },
  {
    // The password-reset page, which a signed-in user reaches by a mailed recovery link; it is opened at its own address under the project's session, as it is shown after such a link.
    // Anchor on the account's address, which the page renders from the user its server load returns.
    // Marker: the page's root, which its load renders only for a signed-in user: with no session the load leads to the login page.
    name: 'contestant-password-reset',
    fixture: 'raw',
    routeId: 'ContestantAppResetPassword',
    contentTestId: testIds.shared.account.passwordReset.email,
    postLoginTestId: testIds.contestant.passwordReset.page,
    reach: async (page) => {
      const passwordResetPage = createContestantPasswordResetPage(page);
      await passwordResetPage.expectShown();
      await passwordResetPage.expectAddress(TEST_CANDIDATE_EMAIL);
    }
  }
];

/**
 * The entries scanned under the stored session of the user who has NOT accepted the terms of use.
 *
 * A table of its own, so the main loop, which runs under the project's session, does not also emit them: that session's user has accepted and never sees these surfaces.
 */
const TERMS_PENDING_AXE_ROUTES: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The terms-of-use view replaces the page at every protected URL, so it is opened at the home route, and the home markers the other entries use are not rendered.
    // Anchor on the acceptance checkbox, which the view's form renders.
    // Marker: the view's submit button, which only the protected layout renders, and only for a signed-in user who has not accepted.
    name: 'contestant-terms-gate',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.contestant.terms.checkbox,
    postLoginTestId: testIds.contestant.terms.submit
  }
];

/**
 * The entries scanned under the stored session of the user who edits several entities.
 *
 * A table of its own for the reason the terms-pending table is one: the project's session belongs to a user with a single entity, whom the app root redirects to that entity's home and whose menu holds no switch item.
 */
const MULTI_ENTITY_AXE_ROUTES: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The profile selection screen is what the app root renders for this user, so no home marker is on the page.
    // Anchor on an entity card: the screen shows a loading indicator until the cards it lists have been provided, so a card exists only once the user's entities have rendered.
    // Marker: the wrapper of the screen's groups, which the selection screen alone renders.
    name: 'contestant-entity-selection',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.voter.results.card,
    postLoginTestId: testIds.contestant.entitySelection.list
  },
  {
    // The nav drawer of a user with several entities, opened over the home of the first entity the selection screen lists, and reached as that user reaches it: by activating the card. The drawer opens through the fixture, for the reason given at `contestant-nav-menu`.
    // Anchor on a nav menu item, which exists only once the drawer is open.
    // Marker: the switch item, which the menu renders only for a user who edits several entities and only on an entity's pages.
    name: 'contestant-nav-menu-switch',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.shared.navigation.menuItem,
    postLoginTestId: testIds.contestant.nav.switchEntity,
    reach: async (page) => {
      await page
        .getByTestId(testIds.contestant.entitySelection.list)
        .getByTestId(testIds.voter.results.cardAction)
        .first()
        .click();
      await page.waitForURL(contestantHomeUrlRe(), { timeout: TIMEOUTS.slowPage });
      await page
        .getByTestId(testIds.contestant.home.statusMessage)
        .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
      const navMenu = createNavMenu(page);
      await navMenu.openMobileNav();
      await navMenu.expectSwitchEntityItem();
    }
  },
  {
    // The nav drawer of the same user over the home of the organization it edits, which has answered nothing, so that its preview is closed; the preview item is clicked, so that the reason it is closed is shown under it. The drawer opens through the fixture, for the reason given at `contestant-nav-menu`.
    // Anchor on a nav menu item, which exists only once the drawer is open.
    // Marker: the shown reason, which the menu renders only once a closed item is clicked.
    name: 'contestant-nav-reason-open',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.shared.navigation.menuItem,
    postLoginTestId: testIds.contestant.nav.closedReason,
    reach: async (page) => {
      await openOrganizationHome(page);
      const navMenu = createNavMenu(page);
      await navMenu.openMobileNav();
      await navMenu.openClosedItemReason('preview', 'previewNotReady');
    }
  },
  {
    // The profile of the same organization with a logo chosen but not saved, open in the image editor with its background taken away, so that the colour field, the slider and the second switch are shown.
    // Anchor on the hex field of the profile, which the page renders for an organization alone.
    // Marker: the editor's switch that takes the background away, which the dialog shows for a logo alone.
    name: 'org-profile-image-editor',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.contestant.profile.colorHex,
    postLoginTestId: testIds.shared.inputImageEditorBackground,
    reach: async (page) => {
      await openOrganizationHome(page);
      await createContestantHomePage(page).clickTask('profile');
      const profilePage = createContestantProfilePage(page);
      await profilePage.expectLoaded();
      await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
      await profilePage.expectIdentity({ entityType: 'organization', nameState: 'editable' });
      await profilePage.uploadLogo(PORTRAIT_PATH);
      await profilePage.openImageEditor();
      await profilePage.takeImageBackgroundAway();
    }
  }
];

/**
 * The entries scanned under the stored session of the user who edits no entity.
 */
const NO_ENTITY_AXE_ROUTES: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The "nothing to edit" view is what the app root renders for this user, so no home marker is on the page.
    // Anchor on the signed-in email, which the view renders from the user the protected load returns.
    // Marker: the view's own logout button, which only this view renders.
    name: 'contestant-nothing-to-edit',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.contestant.nothingToEdit.email,
    postLoginTestId: testIds.contestant.nothingToEdit.logout
  }
];

/** A password the form accepts and a confirmation that differs from it, so the form refuses the pair at the confirmation. */
const MISMATCHED_PASSWORDS = Object.freeze({ password: 'Mismatch-One-7q!', confirmation: 'Mismatch-Two-8r?' });

/**
 * The entries scanned under the stored session of the user whose account has no password.
 *
 * Neither entry saves a password: the first presses nothing, and the second presses the main button with a confirmation that differs from the password, which the form refuses before anything is sent. So every reader of the session meets the view.
 */
const PASSWORDLESS_AXE_ROUTES: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The set-password view replaces the page at every protected URL, so it is opened at the home route; the reach asserts that it names this session's account.
    // Anchor on the view's root, which the protected layout renders in place of the page.
    // Marker: the same root, which only a signed-in user whose account has no password is shown.
    name: 'contestant-set-password-gate',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.contestant.setPasswordGate.container,
    postLoginTestId: testIds.contestant.setPasswordGate.container,
    reach: async (page) => {
      const setPasswordGate = createContestantSetPasswordGate(page);
      await setPasswordGate.expectShown();
      await setPasswordGate.expectAddress(TEST_PASSWORDLESS_EMAIL);
    }
  },
  {
    // The same view after its main button was pressed with a confirmation that differs from the password: the confirmation's field in error, with focus on it. Nothing is saved.
    // Anchor on the view's root, as above.
    // Marker: the confirmation's error, which the form shows only after it refused the pair.
    name: 'contestant-set-password-gate-invalid',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.contestant.setPasswordGate.container,
    postLoginTestId: testIds.shared.account.passwordSetter.confirmationError,
    reach: async (page) => {
      const setPasswordGate = createContestantSetPasswordGate(page);
      await setPasswordGate.expectShown();
      await setPasswordGate.expectAddress(TEST_PASSWORDLESS_EMAIL);
      await setPasswordGate.submit(MISMATCHED_PASSWORDS.password, MISMATCHED_PASSWORDS.confirmation);
      await createContestantPasswordSetter(page).expectFieldError('confirmation');
    }
  }
];

/** The flow that creates the users whose links the confirm page's scans open, under this spec's own prefix. */
const confirmPageFlow = createInvitationFlow(undefined, {
  addressPrefix: CONTESTANT_A11Y_SCAN_ADDRESS_PREFIX
});

/**
 * The entry scanned with the confirm page open in the project's signed-in browser, for a link mailed to another address.
 */
const CONFIRM_PAGE_SIGNED_IN_ROUTES: ReadonlyArray<EntryAxeRoute> = [
  {
    // A fresh user, who holds a project invitation so that the link is mailed, asks for a sign-in link; the link, as received, is followed to its confirm page in the base candidate's browser and never confirmed.
    // Marker: the notice that the browser is signed in, which the page renders only for a browser that holds a session.
    name: 'auth-confirm-signed-in',
    routeId: 'AuthConfirm',
    // The mailed link names the locale it was asked for; that locale is the default, whose prefix lands on the unprefixed address.
    // The page renders under the root layout alone, with no header.
    layoutChrome: false,
    reach: async (page) => {
      const user = await confirmPageFlow.createUserWithPassword({ acceptTermsOfUse: true });
      await confirmPageFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
      const request = await confirmPageFlow.askForLink({ email: user.email, locale: 'en' });
      expect(request.outcome, 'the link request handed a mail over').toBe('sent');
      const authConfirmPage = createAuthConfirmPage(page);
      await authConfirmPage.open(await confirmPageFlow.signInLinkToOpen(user.email, { locale: 'en' }));
      await authConfirmPage.expectShown('magiclink');
      await authConfirmPage.expectSignedInNotice(true);
    },
    marker: { testId: testIds.auth.confirm.signedIn },
    alsoShown: [
      { testId: testIds.auth.confirm.page, state: { attribute: 'data-type', value: 'magiclink' } },
      { testId: testIds.auth.confirm.cancel }
    ]
  }
];

/**
 * Expand EVERY category expander on the questions overview, through the overview fixture's `expandAllCategories`: it opens each disclosure button that reads `aria-expanded="false"` and asserts every one reads "true", so it is idempotent.
 */
async function expandEveryCategory(page: Page): Promise<void> {
  await createContestantQuestionsOverviewPage(page).expandAllCategories();
}

/**
 * From the profile selection screen, open the home of the organization the user edits by activating its card, which is in the screen's last group: the candidates are listed before it.
 */
async function openOrganizationHome(page: Page): Promise<void> {
  // The groups exist only once the page has provided the user's entities, after it has hydrated; until then the list shows its loading state. A card is the sign, as at `contestant-entity-selection`.
  await page
    .getByTestId(testIds.contestant.entitySelection.list)
    .getByTestId(testIds.voter.results.card)
    .first()
    .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
  const organizationGroup = page.getByTestId(testIds.contestant.entitySelection.group).last();
  await expect(organizationGroup).toHaveAttribute('data-entity-type', 'organization');
  await organizationGroup.getByTestId(testIds.voter.results.cardAction).first().click();
  await page.waitForURL(contestantHomeUrlRe(), { timeout: TIMEOUTS.slowPage });
  await page
    .getByTestId(testIds.contestant.home.statusMessage)
    .waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
}

/**
 * Open the logout modal over a page that holds an unsaved draft, so that nothing can sign out the stored session the test runs in, and assert that the modal says only that the changes will be lost.
 *
 * - The page's clock is held still before the press, so the modal's count never ends.
 * - The sign-out request is answered with a failure before the press, so it never reaches the server.
 * - Both cookies of the count are removed from the context once the modal is open. The browser drops the deadline's cookie at the count's end plus its grace by its own clock, which the held page clock does not stop, and the server's request hook signs out a request that carries the pending id without it. With neither cookie stored, the hook has no count to act on, however long the scan takes.
 *
 * @param page - The page the scan runs on.
 * @param headerLogout - The header's Log out fixture over `page`, created before the draft was written.
 */
async function openUnsavedLogoutModal(page: Page, headerLogout: HeaderLogoutFixture): Promise<void> {
  await headerLogout.holdClockStill();
  await headerLogout.failSignOut();
  await headerLogout.pressExpectingDialog();
  await headerLogout.expectLogoutDeadlineSet();
  await page.context().clearCookies({ name: COOKIE.logoutPending });
  await page.context().clearCookies({ name: COOKIE.logoutDeadline });
  await headerLogout.expectNoLogoutDeadline();
  await headerLogout.expectModalSaysUnsavedAlone();
  await headerLogout.expectNoSignOutRequest();
}

for (const entry of CONTESTANT_AXE_ROUTES) {
  declareScans(entry);
}

// axe checks the disclosure's markup but never presses a key; the keys are pressed here. The test only toggles disclosure state, which is not persisted, so the shared session and the candidate's answers are left as they are.
test('the category expander of the questions list opens and closes with Enter and Space', async ({ page }) => {
  const overview = createContestantQuestionsOverviewPage(page);
  await overview.goToPage();
  await waitForNavigationFocusReset(page);
  await overview.expandAllCategories();
  await overview.expectCategoryOpen(0);

  const toggle = overview.getCategoryToggle(0);
  await toggle.focus();
  await expect(toggle).toBeFocused();

  await toggle.press('Enter');
  await overview.expectCategoryClosed(0);
  await expect(toggle).toBeFocused();

  await toggle.press('Space');
  await overview.expectCategoryOpen(0);
});

// axe has no rule for non-text contrast (SC 1.4.11), so a field whose edge cannot be seen passes the scans above; the edge of a profile field, on a page with no shaded frame, is measured instead. The page is only opened and read.
test('a profile field has an edge of at least 3:1 contrast in the light and the dark theme', async ({
  page
}, testInfo) => {
  const profilePage = createContestantProfilePage(page);
  const ratios = await measureContrastInSchemes(
    page,
    async () => {
      await profilePage.open();
      return profilePage.getQuestionField(PROFILE_LINK_QUESTION_LABEL);
    },
    measureControlBoundaryContrast
  );
  for (const [scheme, ratio] of Object.entries(ratios))
    testInfo.annotations.push({ type: 'border-contrast', description: `${scheme}=${ratio.toFixed(2)}` });
  for (const [scheme, ratio] of Object.entries(ratios))
    expect(ratio, `the edge contrast of a profile field in the ${scheme} theme`).toBeGreaterThanOrEqual(
      NON_TEXT_CONTRAST_MINIMUM
    );
});

// axe does not measure placeholder contrast, so the compact open-answer field of the questions list, whose placeholder is its only visible label, passes the scans above whatever colour the placeholder is drawn in; it is measured instead. The base candidate's opinion answers hold no open answer, so their cards show the compact field. The page is only opened and read.
test('the placeholder of the compact open-answer field has at least 4.5:1 contrast in the light and the dark theme', async ({
  page
}, testInfo) => {
  const overview = createContestantQuestionsOverviewPage(page);
  const ratios = await measureContrastInSchemes(
    page,
    async () => {
      await overview.goToPage();
      await overview.expandAllCategories();
      const compact = page.getByTestId(testIds.contestant.questions.commentCompact).first();
      await expect(compact).toBeVisible({ timeout: TIMEOUTS.page });
      return compact;
    },
    measurePlaceholderContrast
  );
  for (const [scheme, ratio] of Object.entries(ratios))
    testInfo.annotations.push({ type: 'placeholder-contrast', description: `${scheme}=${ratio.toFixed(2)}` });
  for (const [scheme, ratio] of Object.entries(ratios))
    expect(
      ratio,
      `the placeholder contrast of the compact open-answer field in the ${scheme} theme`
    ).toBeGreaterThanOrEqual(TEXT_CONTRAST_MINIMUM);
});

// The session is scoped HERE rather than on the project. The project's session belongs to a user who has accepted the terms of use; the terms-of-use view is reached only by one who has not. The path is declared once, in `testCredentials.ts`, and imported by the setup that writes the file and by this spec, so no session path is spelled in this file.
test.describe(() => {
  test.use({ storageState: TERMS_PENDING_STORAGE_STATE });

  for (const entry of TERMS_PENDING_AXE_ROUTES) {
    declareScans(entry);
  }

  // axe has no rule for non-text contrast (SC 1.4.11), so a box whose border cannot be seen passes the scans above; its border is measured instead.
  test('the unchecked terms checkbox has a border of at least 3:1 contrast in the light and the dark theme', async ({
    page
  }, testInfo) => {
    const termsPage = createContestantTermsOfUsePage(page);
    const ratios = await measureContrastInSchemes(page, async () => {
      await termsPage.open();
      await expect(termsPage.getCheckbox()).not.toBeChecked();
      return termsPage.getCheckbox();
    });
    for (const [scheme, ratio] of Object.entries(ratios))
      testInfo.annotations.push({ type: 'border-contrast', description: `${scheme}=${ratio.toFixed(2)}` });
    for (const [scheme, ratio] of Object.entries(ratios))
      expect(
        ratio,
        `the border contrast of the unchecked terms checkbox in the ${scheme} theme`
      ).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM);
  });
});

// The session is scoped here for the same reason: the selection screen and the switch item exist only for a user who edits several entities, and the project's user edits one. The scans read this session and leave it as it is: every reader of the run loads the same file.
test.describe(() => {
  test.use({ storageState: MULTI_ENTITY_STORAGE_STATE });

  for (const entry of MULTI_ENTITY_AXE_ROUTES) {
    declareScans(entry);
  }
});

// The "nothing to edit" view is reached only by a signed-in user with no grant. The scans read this session and leave it as it is: the view's logout button is the reach marker and is never pressed.
test.describe(() => {
  test.use({ storageState: NO_ENTITY_STORAGE_STATE });

  for (const entry of NO_ENTITY_AXE_ROUTES) {
    declareScans(entry);
  }
});

// The set-password view is reached only by a signed-in user whose account has no password. The session was made through a mailed link and is read-only for the run: no entry here saves a password or signs out.
test.describe(() => {
  test.use({ storageState: PASSWORDLESS_STORAGE_STATE });

  for (const entry of PASSWORDLESS_AXE_ROUTES) {
    declareScans(entry);
  }

  // axe does not measure placeholder contrast, and the placeholder is a password field's only visible label. This view fills its fields with `base-200`, the closer to the placeholder's colour of the two fills, so the sign-in fields are covered too.
  test('the placeholder of a password field has at least 4.5:1 contrast in the light and the dark theme', async ({
    page
  }, testInfo) => {
    const ratios = await measureContrastInSchemes(
      page,
      async () => {
        await createContestantSetPasswordGate(page).open();
        return page.getByTestId(testIds.shared.account.password.field).first();
      },
      measurePlaceholderContrast
    );
    for (const [scheme, ratio] of Object.entries(ratios))
      testInfo.annotations.push({ type: 'placeholder-contrast', description: `${scheme}=${ratio.toFixed(2)}` });
    for (const [scheme, ratio] of Object.entries(ratios))
      expect(ratio, `the placeholder contrast of a password field in the ${scheme} theme`).toBeGreaterThanOrEqual(
        TEXT_CONTRAST_MINIMUM
      );
  });
});

// The confirm page is opened under the project's own session, the base candidate's, for a link mailed to a user this describe creates. The link is never confirmed, so the session is left as it is; the hooks remove every user under the describe's prefix with their invitations. The project runs its tests in parallel, so the describe runs its two scans in order, one after the other: a hook can then never remove the user of a scan that is still running, and a failed light scan still leaves its dark twin to run.
test.describe(() => {
  test.describe.configure({ mode: 'default' });

  test.beforeAll(async () => {
    await confirmPageFlow.removeEverythingUnderPrefix();
  });

  test.afterAll(async () => {
    await confirmPageFlow.removeEverythingUnderPrefix();
    expect(await confirmPageFlow.leftoversUnderPrefix()).toEqual({ invitations: 0, users: 0 });
  });

  declareEntryScans(CONFIRM_PAGE_SIGNED_IN_ROUTES);
});
