# 206-12 inventory: Buttons with an href and the role locators that reach them

Taken at HEAD `235b808c5` before any edit of this plan. Contestant-dir check (`git log --oneline cd333bd66..HEAD -- apps/frontend/src/routes/contestant/ apps/frontend/src/lib/contexts/contestant/ apps/frontend/src/lib/contestant/ apps/frontend/src/lib/components/`): 31 commits, the latest `8ffec9705`; none touches `Button.svelte`'s role line since `d96392bea` (added `disabledReasonId`), so the change is applied on top of HEAD.

## Table 1: every `<Button>` under `apps/frontend/src` that passes `href`

72 usages in 45 files (a parser of whole `<Button …>` tags, multi-line ones included). Wrappers that forward their rest props to a `Button` (`ButtonWithConfirmation`, `LogoutButton`, `QuestionExtendedInfoButton`, `DataConsentInfoButton`) are never given an `href` by any caller (grep of each wrapper's call sites: 0 `href`).

| file:line | text | `data-testid` | `onclick` | kind |
|---|---|---|---|---|
| `lib/admin/components/jobs/FeatureJobs.svelte:70` | `Go to Feature` | `—` | no | navigates |
| `lib/contestant/components/actAsBanner/ActAsBanner.svelte:86` | `t('contestantApp.actAs.exit')` | `contestant-act-as-exit` | no | navigates |
| `lib/contestant/components/nothingToEdit/NothingToEdit.svelte:74` | `t('contestantApp.nothingToEdit.settings')` | `contestant-nothing-to-edit-settings` | no | navigates |
| `lib/contestant/components/passwordSignIn/PasswordSignIn.svelte:130` | `t('common.account.forgotPassword')` | `via spread` | no | navigates |
| `lib/contestant/components/passwordSignIn/PasswordSignIn.svelte:132` | `t('common.account.noPasswordYet')` | `via spread` | no | navigates |
| `lib/dynamic-components/accountScreens/EmailSentScreen.svelte:114` | `t('common.account.emailSent.changeAddress')` | `email-sent-change-address` | no | navigates |
| `lib/dynamic-components/accountScreens/EmailSentScreen.svelte:119` | `t('common.return')` | `email-sent-return` | no | navigates |
| `lib/dynamic-components/accountScreens/ForgotPasswordScreen.svelte:119` | `t('common.return')` | `forgot-password-return` | no | navigates |
| `lib/dynamic-components/contactSupport/ContactSupport.svelte:107` | `t('contestantApp.common.contactSupport')` | `contestant-contact-support` | no | navigates |
| `lib/dynamic-components/contactSupport/ContactSupport.svelte:116` | `t('contestantApp.common.contactSupport')` | `contestant-contact-support` | no | navigates |
| `lib/dynamic-components/survey/SurveyButton.svelte:51` | `clicked ? t('dynamic.survey.thanks') : t('dynamic.survey.button')` | `survey-button` | yes | navigates |
| `lib/layouts/main/Banner.svelte:72` | `t('help.title')` | `header-help` | no | navigates |
| `lib/layouts/main/Banner.svelte:81` | `t('results.title.results')` | `voter-banner-results` | no | navigates |
| `routes/(voters)/(located)/questions/+layout.svelte:319` | `t('results.title.browse')` | `—` | no | navigates |
| `routes/(voters)/(located)/questions/+layout.svelte:320` | `t('common.returnHome')` | `—` | no | navigates |
| `routes/(voters)/(located)/questions/category/[categoryId]/+page.svelte:111` | `t('common.continue')` | `voter-questions-category-start` | no | navigates |
| `routes/(voters)/(located)/questions/category/[categoryId]/+page.svelte:117` | `nextCategoryId ? t('questions.category.skip') : t('questions.skipToResults')` | `voter-questions-category-skip` | no | navigates |
| `routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte:195` | `t('questions.title')` | `—` | no | navigates |
| `routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte:196` | `t('common.returnHome')` | `—` | no | navigates |
| `routes/(voters)/+page.svelte:43` | `t('dynamic.frontPage.startButton')` | `voter-home-start` | no | navigates |
| `routes/(voters)/about/+page.svelte:76` | `t('common.returnHome')` | `voter-about-return` | no | navigates |
| `routes/(voters)/info/+page.svelte:55` | `t('common.returnHome')` | `voter-info-return` | no | navigates |
| `routes/(voters)/intro/+page.svelte:53` | `t('dynamic.intro.continue')` | `voter-intro-start` | no | navigates |
| `routes/(voters)/privacy/+page.svelte:105` | `t('common.returnHome')` | `voter-privacy-return` | no | navigates |
| `routes/admin/(protected)/+page.svelte:20` | `t('adminApp.contestants.title')` | `—` | no | navigates |
| `routes/admin/(protected)/+page.svelte:26` | `t('adminApp.pendingTasks.title')` | `—` | no | navigates |
| `routes/admin/(protected)/+page.svelte:32` | `Jobs Monitoring` | `—` | no | navigates |
| `routes/admin/(protected)/+page.svelte:34` | `t('adminApp.argumentCondensation.title')` | `—` | no | navigates |
| `routes/admin/(protected)/+page.svelte:40` | `t('adminApp.factorAnalysis.title')` | `—` | no | navigates |
| `routes/admin/(protected)/+page.svelte:47` | `t('adminApp.questionInfo.title')` | `—` | no | navigates |
| `routes/admin/(protected)/contestants/+page.svelte:227` | `t('adminApp.contestants.pager.previous')` | `admin-contestants-previous` | no | navigates |
| `routes/admin/(protected)/contestants/+page.svelte:234` | `t('adminApp.contestants.pager.next')` | `admin-contestants-next` | no | navigates |
| `routes/admin/(protected)/pending-tasks/+page.svelte:513` | `t('adminApp.pendingTasks.pager.previous')` | `admin-pending-tasks-previous` | no | navigates |
| `routes/admin/(protected)/pending-tasks/+page.svelte:520` | `t('adminApp.pendingTasks.pager.next')` | `admin-pending-tasks-next` | no | navigates |
| `routes/admin/login/+page.svelte:201` | `t('common.account.forgotPassword')` | `admin-login-forgot-password` | no | navigates |
| `routes/admin/login/+page.svelte:205` | `t('common.account.noPasswordYet')` | `admin-login-no-password-yet` | no | navigates |
| `routes/auth/confirm/+page.svelte:78` | `t('authConfirm.cancel')` | `auth-confirm-cancel` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte:649` | `t('common.return')` | `profile-return` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+layout.svelte:73` | `t('common.return')` | `contestant-questions-none-return` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte:217` | `t('contestantApp.questions.answerOneByOne')` | `contestant-questions-start` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte:242` | `t('contestantApp.questions.enterMissingAnswers')` | `contestant-questions-continue` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte:337` | `t('common.home')` | `contestant-questions-home` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte:509` | `t('common.return')` | `contestant-questions-return` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte:226` | `t('contestantApp.entitySelection.switch')` | `contestant-home-switch-profile` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte:266` | `t('contestantApp.home.emailTask', { email: pendingEmail` | `—` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte:278` | `t(taskLabelKey(task, answersLocked))` | `TASK_TEST_ID[task.id]` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte:300` | `t('contestantApp.home.preview')` | `contestant-home-preview` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte:331` | `actionLabel` | `contestant-home-continue` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/constituencies/+page.svelte:297` | `t('common.cancel')` | `contestant-nomination-cancel` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/+page.svelte:650` | `t('contestantApp.nominations.details.changeSelection')` | `contestant-nomination-change-selection` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/elections/+page.svelte:180` | `t('common.cancel')` | `contestant-nomination-cancel` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/+page.svelte:463` | `t('contestantApp.nominations.edit')` | `contestant-nomination-edit` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/+page.svelte:477` | `t('contestantApp.nominations.add')` | `contestant-nominations-add` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/+page.svelte:496` | `t(BUTTON_LABEL[target.action])` | `contestant-nominations-continue` | no | navigates |
| `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/+page.svelte:506` | `t('common.return')` | `contestant-nominations-return` | no | navigates |
| `routes/contestant/(protected)/settings/+page.svelte:249` | `t('contestantApp.common.contactSupport')` | `settings-contact-support` | no | navigates |
| `routes/contestant/(protected)/settings/+page.svelte:262` | `t('common.return')` | `settings-return` | no | navigates |
| `routes/contestant/help/+page.svelte:49` | `t('common.home')` | `contestant-help-home` | no | navigates |
| `routes/contestant/login/+page.svelte:174` | `t('contestantApp.login.signInWithEmail')` | `login-sign-in-link` | no | navigates |
| `routes/contestant/login/+page.svelte:191` | `t('contestantApp.register.register')` | `login-register-link` | no | navigates |
| `routes/contestant/login/+page.svelte:198` | `t('contestantApp.help.title')` | `login-help-link` | no | navigates |
| `routes/contestant/login/email/+page.svelte:177` | `t('common.return')` | `login-return` | no | navigates |
| `routes/contestant/privacy/+page.svelte:46` | `t('common.home')` | `contestant-privacy-home` | no | navigates |
| `routes/contestant/register/+page.svelte:350` | `t('common.login')` | `contestant-register-registered-notice-login` | no | navigates |
| `routes/contestant/register/+page.svelte:355` | `t('common.account.forgotPassword')` | `contestant-register-registered-notice-forgot-password` | no | navigates |
| `routes/contestant/register/+page.svelte:453` | `t('contestantApp.register.didYouAlreadyRegister')` | `register-login-link` | no | navigates |
| `routes/contestant/register/+page.svelte:457` | `t('common.return')` | `register-return` | no | navigates |
| `routes/contestant/register/code/email/+page.svelte:122` | `t('common.return')` | `register-email-return` | no | navigates |
| `routes/contestant/register/code/sign-in/+page.svelte:169` | `t('common.return')` | `register-sign-in-return` | no | navigates |
| `routes/contestant/register/identity-provider/error/+page.svelte:102` | `t( data.errorClass === 'noAccount' ? 'contestantApp.register.register' : 'contestantApp.identityProvider.error.tryAgain' )` | `identity-provider-error-try-again` | no | navigates |
| `routes/contestant/register/identity-provider/error/+page.svelte:119` | `t('common.return')` | `identity-provider-error-return` | no | navigates |
| `routes/contestant/register/identity-provider/error/+page.svelte:95` | `t('contestantApp.identityProvider.error.tryAgain')` | `identity-provider-error-try-again` | no | navigates |

**"acts" usages: none.** The one `href` Button with an `onclick`, `SurveyButton.svelte:51`, records that the survey was opened and tracks it, then lets the link open the survey in a new tab: it navigates. No call site passes `role="button"`.

## Table 2: every role-based locator in `tests/` and in the frontend unit tests

Classes: **move** = "href Button → move to link"; **stays-button** = "a `<button>` → stays"; **stays-other** = "a non-Button control → stays"; **stays-set** = "selector set that also lists `a` or `[role=link]` → stays"; **extend** = "extend: add `[role=\"link\"]`".

### E2E: `getByRole('button'` (56 calls in 26 files)

| file:line | control reached | class | moved |
|---|---|---|---|
| `tests/tests/deployed/voter.smoke.ts:22` | consent prompt Decline (`<button>`, onclick) | stays-button | — |
| `tests/tests/specs/admin/admin-access.spec.ts:94` | 'Jobs Monitoring' on the Admin home (`routes/admin/(protected)/+page.svelte:32`, href) | **move** | yes |
| `tests/tests/specs/admin/admin-nomination-review.spec.ts:909` | dialog 'Confirm all nominations' (onclick) | stays-button | — |
| `tests/tests/specs/admin/admin-contestants.spec.ts:220` | `adminApp.contestants.title` on the Admin home (`+page.svelte:20`, href) | **move** | yes |
| `tests/tests/specs/admin/admin-contestants.spec.ts:644,654,708,713,876` | confirm / unconfirm / detach dialog buttons (onclick) | stays-button | — |
| `tests/tests/specs/perm/perm-closed-project.spec.ts:155` | 'Jobs Monitoring' on the Admin home (href) | **move** | yes |
| `tests/tests/specs/voter/voter-prefs-tracking.spec.ts:130,322,413,470` | consent Grant (`<button>`) | stays-button | — |
| `tests/tests/specs/voter/voter-tracking-consent-free.spec.ts:132,257` | consent Grant / Deny | stays-button | — |
| `tests/tests/specs/voter/voter-pageview-only.spec.ts:55` | consent Grant | stays-button | — |
| `tests/tests/specs/voter/analytics-gpc.spec.ts:69,162` | consent Grant | stays-button | — |
| `tests/tests/specs/voter/voter-journey.spec.ts:938,944,949,954` | party card Show all / Collapse (`<button>`) | stays-other | — |
| `tests/tests/specs/voter/analytics-privacy.spec.ts:110` | consent Grant | stays-button | — |
| `tests/tests/fixtures/shared/popupNotice.fixture.ts:69` | the Alert popup's Close (`Alert.svelte:116`, onclick) | stays-button | — |
| `tests/tests/fixtures/shared/navMenu.fixture.ts:317` | disabled NavItems (already `.or(getByRole('link', { disabled: true }))`) | stays-other | — |
| `tests/tests/fixtures/shared/headerLogout.fixture.ts:323,339,346,355` | logout dialog Continue / Log out / Close | stays-button | — |
| `tests/tests/fixtures/shared/headerLogout.fixture.ts:573,598,599,606` | the logout-failed Alert's Close (onclick) | stays-button | — |
| `tests/tests/fixtures/admin/adminLoginPage.fixture.ts:166` | 'Jobs Monitoring' (`expectAdminHome`) | **move** | yes |
| `tests/tests/fixtures/admin/adminLoginPage.fixture.ts:268` | 'Jobs Monitoring' (`expectHomeShownAtAnyAddress`) | **move** | yes |
| `tests/tests/fixtures/contestant/contestantTermsOfUsePage.fixture.ts:206` | terms expander toggle (`<button>`) | stays-other | — |
| `tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts:143,787` | Move up/down, Deselect (`<button>`) | stays-other | — |
| `tests/tests/fixtures/contestant/contestantHomePage.fixture.ts:349` | the email task row's Button (`[entityId=uuid]/+page.svelte:266`, href Settings) via `followEmailTask` | **move** | yes |
| `tests/tests/fixtures/contestant/contestantLogoutButton.fixture.ts:39,65` | logout dialog Log out / Continue | stays-button | — |
| `tests/tests/fixtures/contestant/contestantNoQuestionsPage.fixture.ts:62` | the neutral page's one control, Return (`(nominated)/questions/+layout.svelte:73`, href) — count 1 | **move** | yes |
| `tests/tests/fixtures/contestant/contestantPrivacyPage.fixture.ts:43,44,51` | consent Grant / Deny | stays-button | — |
| `tests/tests/fixtures/voter/consentPrompt.fixture.ts:123` | `DataConsentInfoButton` (onclick, no href) | stays-button | — |
| `tests/tests/fixtures/voter/questionInfo.fixture.ts:89,108,109` | info expanders (`<button>`) | stays-other | — |
| `tests/tests/fixtures/voter/entityFilters.fixture.ts:204,216,226` | filter dialog Reset / Close (onclick) | stays-button | — |
| `tests/tests/fixtures/voter/voter-journey.fixture.ts:93` | consent Grant in the dialog | stays-button | — |
| `tests/tests/fixtures/voter/resultsPage.fixture.ts:152` | any dialog's close / cancel (onclick; no `href` Button named close/cancel/dismiss on voter routes) | stays-button | — |

`toHaveRole('button')`: none in `tests/`.

### Attribute selectors

| file:line | selector | class | moved |
|---|---|---|---|
| `tests/tests/fixtures/shared/screenShape.fixture.ts:78` | `a[href], button, input, select, textarea, [role="button"]` | **extend** (a disabled `href` Button is now an `<a role="link">` with no `href`) | yes |
| `tests/tests/fixtures/shared/pageGeometry.fixture.ts:174` | `…, button, a, [role=button], …` | stays-set | — |
| `tests/tests/fixtures/contestant/contestantNominationsPage.fixture.ts:97` | `a, button, …, [role="button"], [role="link"], …` | stays-set | — |
| `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/page.svelte.test.ts:948,951` | `a, button, [role="button"], [role="link"]` | stays-set | — |

### Frontend unit tests (found failing in Task 1 after the role change; all in `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/page.svelte.test.ts`)

| line | element | class | moved |
|---|---|---|---|
| 376 | blocked task rows (`disabledReasonId` → `<button>`) | stays-button | — |
| 525, 530 | each task row's control and the `.sr-only` sentences' `closest('[role="button"]')`, CANDIDATE_NONE | **move**: per element (an `<a>` has no role attribute, a `<button>` has `button`); sentences inside `a[href], [role="button"]` | yes |
| 685 | profile / questions open rows (`<a href>`) | **move** | yes |
| 706 | preview closed with a reason (`<button>`) | stays-button | — |
| 816, 821 | as 525/530, NOTHING_FILLED | **move** | yes |
| 1106 | the email task row's `<a href>` | **move** | yes |
| 1208 | Switch profile `<a href>` | **move** | yes |

### Setup projects and fixture methods that reach a **move** row

| move row | reached by |
|---|---|
| `adminLoginPage.expectAdminHome` ('Jobs Monitoring') | setup `tests/tests/setup/perm/perm-candidate-editing.setup.ts:42`; `fixtures/admin/admin-account-flows.ts:182,190`; `fixtures/admin/adminContestants.fixture.ts:653`; specs `admin-access`, `admin-account-flows`, `invitation-landing` |
| `adminLoginPage.expectHomeShownAtAnyAddress` | spec `admin-access.spec.ts:360` |
| `contestantHomePage.followEmailTask` | spec `contestant-identity-provider.spec.ts:413,473` |
| `contestantNoQuestionsPage.expectNeutralPage` | spec `perm-organization-editing.spec.ts:411,842,1009` |
| `admin-access.spec.ts:94`, `admin-contestants.spec.ts:220`, `perm-closed-project.spec.ts:155` | their own specs |
| `screenShape.fixture.ts:78` | every caller of the screen-shape fixture (Table 3) |

## Table 3: the affected-project map (Task 3)

Projects whose specs Task 2 changed, or whose specs or setups call a changed fixture method (followed from each fixture method to its callers, then `npx playwright test -c tests/playwright.config.ts --list` to map spec files to projects), plus the three scan projects. The `screenShape` extension reaches every caller of `contestantEmailSentPage.shape` and `contestantLoginPage.refusalShape`.

| project | how it is reached | moved tests (titles) |
|---|---|---|
| `admin-access` | spec line 94 (`postGateContent`), `adminLoginPage.expectAdminHome`, `expectHomeShownAtAnyAddress` | every test of the project that signs in or asserts the home behind the gate (17 tests) |
| `admin-contestants` | spec line 219, `signInToAdminApp` → `expectAdminHome` | `list: the candidates tab shows the reserved contestants with their states and nomination cells`; every test that signs in through `signInToAdminApp` |
| `admin-nomination-review` | `signInToAdminApp` → `expectAdminHome` | every test that signs in through `signInToAdminApp` |
| `admin-account-flows` | `expectAdminHome` (spec and `fixtures/admin/admin-account-flows.ts`), `contestantEmailSentPage` | e.g. `an invited admin with no password who opens the Admin App is asked to choose one there and reaches the Admin home` |
| `invitation-landing` | `expectAdminHome` | e.g. `a link opened in a browser signed in to another account is confirmed only after a notice, and Cancel keeps that account` |
| `perm-closed-project` | spec line 155 | `a grant holder sees the real voter app and the admin shell on a closed project` |
| `data-setup-perm-candidate-editing` (setup) | `perm-candidate-editing.setup.ts:42` → `expectAdminHome` | the setup's one test |
| `contestant-identity-provider` | `contestantHomePage.followEmailTask` | `an identity whose address awaits its link opens its settings from the reminder, …`; `axe accessibility scan — identity-provider-settings-email-pending` and its `(dark)` twin |
| `perm-organization-editing` | `contestantNoQuestionsPage.expectNeutralPage` | `questions: a candidate with no opinion question to answer is offered no questions entry, and the questions URL says so`; `phone: the page for an entity with no opinion question fits the viewport, and its Return link is of full size` (320 and 390 px; renamed from `… and its button is of full size`); `axe accessibility scan — contestant-questions-none` and its `(dark)` twin |
| `contestant-email-registration`, `contestant-password-recovery` | `screenShape` (extend) | the screen-shape comparisons (no locator moved; the selector gained `[role="link"]`) |
| `contestant-entry-scan`, `contestant-a11y-scan`, `a11y-smoke` | scan projects | — |

More than 8 projects: per the covering choice, one covering run `--project perm-closed-project` (its closure is every project but `_probes`) is the targeted green run of every project in it.

### Dependency-closure check of each red run

The plant is scoped to the named controls of one run. Before each red run, the target project's closure (`npx playwright test -c tests/playwright.config.ts --list --project <p>`) was checked for a setup or another project that uses a planted control:

| red run | plant | closure | uses a planted control outside the moved tests? |
|---|---|---|---|
| `admin-contestants` | `text:Contestants` | `data-setup-base`, `data-teardown-base` | no |
| `admin-account-flows` | `text:Jobs Monitoring` | `data-setup-base`, `data-teardown-base` | no |
| `invitation-landing` | `text:Jobs Monitoring` | `data-setup-base`, `data-teardown-base` | no |
| `contestant-identity-provider` | `icon:mail` (the email task row; its text carries the address, it has no test id, and it is the one `href` Button with the `mail` icon) | 896 tests; it holds `data-setup-perm-candidate-editing`, `admin-account-flows`, `admin-contestants`, `admin-nomination-review`, which use 'Jobs Monitoring', so that control is not planted here | no (nothing else finds the email task row by its role) |
| `perm-organization-editing` | `testid:contestant-questions-none-return` | the perm chain up to its own setup | no (`expectNeutralPage` is called only by this project) |

**'Jobs Monitoring' in `admin-access`, `perm-closed-project` and `data-setup-perm-candidate-editing`.** The closure of each of these three holds `admin-account-flows`, `admin-contestants` and `admin-nomination-review` (the anchor projects before the perm chain), which sign in through `expectAdminHome` and so find 'Jobs Monitoring' by its role. A plant of 'Jobs Monitoring' stops them, and with them every project after the anchor, so a red run of any of the three, the setup project included, would have its target "did not run" and could not pass `--red`. The control is a product `Button` that a plant in `Button.svelte` cannot tell apart by the test that reaches it. So 'Jobs Monitoring' is proven red where its closure is clean: `expectAdminHome` (`adminLoginPage.fixture.ts:166`, the locator `data-setup-perm-candidate-editing` uses) in `admin-account-flows` and `invitation-landing`. The three other lines that find the same control by the same `getByRole('link', { name: 'Jobs Monitoring' })` (`admin-access.spec.ts:94`, `adminLoginPage.fixture.ts:268`, `perm-closed-project.spec.ts:155`) are not seen red in a run of their own; they are green in the covering run.
