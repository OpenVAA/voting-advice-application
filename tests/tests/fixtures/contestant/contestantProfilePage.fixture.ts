/**
 * @file contestantProfilePage fixture.
 *
 * Function-fixture for the profile (basic-info) page of a candidate or an organization at `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte`.
 *
 * Surface:
 *  - uploadPortrait({ path, expectError? })       — upload an image file via the file chooser on the profile-image-upload button. When expectError is supplied, additionally assert the i18n error message on the shared input-error node scoped inside the profile-image-upload container.
 *  - expectStaticInfo({ name? })                  — assert the first name the page shows.
 *  - getQuestion(label)                           — locate a per-question wrapper by displayed label (string | RegExp).
 *  - expectQuestionsVisible(labels)               — assert each label appears inside a profile-info-item.
 *  - expectQuestionsAbsent(labels)                — assert none of the labels is present.
 *  - selectOptions(label, options)                — select each option, in order, in the combobox of the multiple-choice question matching `label`.
 *  - expectSelectedOrder(label, options)          — the selected options of that question, in the order shown.
 *  - moveOption(label, option, direction, { by }) — press a selected option's Move up or Move down button, by a click or from the keyboard.
 *  - expectMoveFocused(label, option, direction)  — focus is on that option's Move up or Move down button.
 *  - expectMoveAnnounced(label, text)             — that question's live region of additions, removals and moves says `text`.
 *  - expectNoMoveButtons(label)                   — that question offers no Move button.
 *  - expectSelectedRowsFit(label)                 — each selected row, its Move and Deselect buttons included, lies inside the question's input and the page fits the viewport.
 *  - typeIntoQuestion(label, text)                — type `text` into the field of the displayed locale of the question matching `label`, without leaving it.
 *  - expectAutosaveStatus(label, status)          — the status line of that question says `status`.
 *  - saveAutosaveAgain(label)                     — press the button that the status line of that question offers while it says `changed`.
 *  - expectQuestionText(label, text)              — the field of the displayed locale of that question shows `text`.
 *  - leaveThroughMenuUnasked()                    — leave through the menu's home item and land on the home, with no question asked.
 *  - expectInfoCategoryGroups(groups)             — the editable info questions' category sections, in order: each named by its heading, with the heading's text and the questions inside it.
 *  - expectNoInfoCategoryHeadings()               — no category section and no category heading.
 *  - expectRequiredBadge(label)                   — assert the question matching `label` carries a required marker.
 *  - fillQuestion(label, value)                   — locate by label + fill the inner input/textarea.
 *  - commitQuestion(label, value)                 — fill the question's control and leave it, so that the page takes the value into the draft.
 *  - getQuestionField(label)                      — the editable control of the question matching `label`, the one commitQuestion fills.
 *  - expectQuestionValue(label, value)            — assert the value the question matching `label` shows in its control.
 *  - expectQuestionNotAsked(label)                — assert the profile holds no question matching `label`.
 *  - submit()                                     — click profile-submit.
 *  - expectSubmitMessage()                        — assert the post-submit success / advance state by waiting for navigation away from /profile.
 *  - open() / reload()                            — open the profile of the session's one entity, or reload it, and wait until the entity's data is on the page.
 *  - expectLoaded()                               — wait until the entity's data is on the page, for a profile opened by another fixture.
 *  - expectNoNominationsSection()                 — once the entity's data is on the page, the page shows nothing of the entity's nominations.
 *  - expectIdentity({ entityType, nameState })    — the identity section and its two state attributes.
 *  - expectNameNote(present)                      — the sentence that says whether the name can be changed.
 *  - fillName / fillShortName (locale, text)      — an organization's two multilingual fields, one locale's entry.
 *  - expectName / expectShortName (locale, text)  — the value one locale's field shows.
 *  - expectNamesLocked() / expectNamesEditable()  — every rendered field of the two, disabled or enabled.
 *  - expandNameTranslations()                     — show every locale's field of the two.
 *  - openQuestionTranslations(label)             — show every locale's field of the multilingual question matching `label`.
 *  - expectNameRequiredBadge(present)             — the required badge of the organization's name.
 *  - fillFirstName / fillLastName (text)          — a candidate's two name inputs.
 *  - expectPersonNames(first, last)               — the values the two show.
 *  - expectPersonNamesEditable()                  — both enabled.
 *  - setColor(hex) / clearColor()                 — commit a colour to the hex field, or empty it.
 *  - expectColor(hex) / expectNoColorField()      — the hex field's value, or the absence of the whole field.
 *  - typeInvalidColor(text) / expectColorError()  — commit a text that is no colour to the hex field, and the error the field then shows.
 *  - expectFitsViewport()                         — the page is no wider than its viewport.
 *  - expectColorRowFits()                         — the hex field lies inside its row and the picker inside the hex field, under the label, and the picker is a pointer target of full size.
 *  - expectLockedInfoRowFits(label)               — the row of a locked info question: its control lies inside the row and the viewport, under a label that shows its whole text.
 *  - expectPersonNameRowsFit()                    — the same, for the rows of a candidate's two name inputs.
 *  - uploadLogo(path) / expectLogo()              — choose an image file, and the thumbnail that shows one.
 *  - openImageLarge()                            — press the thumbnail and wait for the dialog that shows the image large.
 *  - openImageEditor()                           — press the button that edits the image and wait for the image editor's dialog.
 *  - takeImageBackgroundAway()                   — in the open image editor of a logo, turn on the switch that takes the background away, and wait for the controls it shows.
 *  - shownImageUrl()                             — the address of the image the image field shows.
 *  - expectRemoveBesideThumbnail()                — the button that removes the image is in the image field's row, wholly to the right of the thumbnail and level with it, and a pointer target of full size.
 *  - removeImage() / expectNoImage()              — press the image's Remove, and the field with no image and no Remove.
 *  - save({ expect })                             — press Save and wait for the outcome the caller names: the navigation away, or a message.
 *  - saveThroughReread()                          — press Save where the save stays and reads the user's entities again, and assert that the page was not replaced by that read.
 *  - expectSaveMessage(outcome)                   — the outcome the message region carries; for `changed`, with the message that says the data changed elsewhere.
 *  - expectSaveBlockedBy(label)                   — Save is marked unavailable but stays focusable, and the sentence above it, which describes it, names the question matching `label`, whose field holds an entry it refused.
 *  - pressBlockedSave(label)                      — press the unavailable Save from the keyboard, and assert that the page stays and focus moves to that question's field.
 *  - expectSubmitLabel(kind)                      — the Save button reads as one that continues or as one that returns.
 *  - expectSaveFocused()                          — focus is on the Save button.
 *  - leaveThroughMenu({ answer })                 — try to leave through the menu's home item, and answer the question the page asks about unsaved changes.
 *
 * **General API principle:** question methods take the DISPLAYED label (string | RegExp). Specs holding externalIds resolve to labels via base at the call site.
 *
 * **Rigidity contract:** NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions. This fixture is one of three that DOES use `expect.soft` — 3 call sites, in the profile-field readers below, so one wrong field reports alongside the rest of the form rather than masking it. It is outside `SOFT_ASSERTION_BUDGETS`, which is deliberately scoped to `voter-journey.spec.ts`; see the note above that table in `playwright.config.ts`.
 */

import { expect } from '@playwright/test';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import { PROFILE_SAVE_TIMEOUT, TIMEOUTS } from '../../helpers';
import { buildEntityLessRoute, contestantUrlOutsideRe, contestantUrlRe } from '../../utils/contestantEntityUrl';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { localePath } from '../../utils/localePath';
import { testIds } from '../../utils/testIds';
import { createMultilingualTextField } from '../shared/multilingualTextFieldFixture.fixture';
import { createNavMenu } from '../shared/navMenu.fixture';
import { createPageGeometry, MIN_TARGET_SIZE } from '../shared/pageGeometry.fixture';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { Dialog, Locator, Page } from '@playwright/test';

/**
 * Image-upload error variant keys. Mapped to i18n message keys at `apps/frontend/src/lib/components/input/Input.svelte:270-272`:
 *  - invalidFile  → 'components.input.error.invalidFile'  ("Invalid file type")
 *  - oversizeFile → 'components.input.error.oversizeFile' ("File too large")
 *
 * The exact rendered strings depend on the active i18n bundle; the fixture asserts on a stable substring rather than the full localized message so spec assertions remain robust across locale switches.
 */
const IMAGE_ERROR_CONTAINS: Readonly<Record<'invalidFile' | 'oversizeFile', RegExp>> = Object.freeze({
  invalidFile: /invalid|not.*image|wrong.*format/i,
  oversizeFile: /large|size|max/i
});

/** The required badge's screen-reader text in English, and not the "Required language" line of a field that requires one locale. */
const REQUIRED_BADGE_TEXT = /Required(?! language)/;

/** The name of the property a step sets on an element of the page, to find out later whether the element is still the same one. */
const KEPT_ELEMENT_PROPERTY = 'e2eKeptElement';

/** The file name of the request with which the app reads its server loads again without a navigation. */
const LOAD_DATA_REQUEST = '__data.json';

/** The accessible name of the colour field's picker in English: the field's label and the picker's own. */
const COLOR_PICKER_NAME = /Colou?r picker/i;

/** The value of the identity section's `data-name-state` attribute. */
export type ProfileNameState = 'editable' | 'locked-confirmed' | 'locked-answers';

/** The value of the save-message region's `data-outcome` attribute while it holds a message. */
export type ProfileSaveOutcome = 'failed' | 'name-refused' | 'changed';

/** What the Save button's label says the save leads to: onward, or back. */
export type ProfileSubmitLabel = 'continue' | 'return';

/** The word of the English label that tells the two kinds apart: "Save and Continue" or "Continue" from "Save and Return" or "Return". */
const SUBMIT_LABEL_TEXT: Readonly<Record<ProfileSubmitLabel, RegExp>> = Object.freeze({
  continue: /Continue/,
  return: /Return/
});

export function createContestantProfilePage(page: Page) {
  /** Wait until a save has left the profile page, with the budget of the save's writes. */
  async function expectLeftAfterSave(): Promise<void> {
    await expect(page).toHaveURL(contestantUrlOutsideRe('/profile'), { timeout: PROFILE_SAVE_TIMEOUT });
  }

  /**
   * Locate the per-question wrapper (data-testid="contestant-profile-info-item") whose visible content matches `label` (string | RegExp). Returns the filtered Locator without awaiting — caller chains an action.
   */
  function questionLocator(label: string | RegExp): Locator {
    return page.getByTestId(testIds.contestant.profile.infoItem).filter({ hasText: label });
  }

  /** A selected option's Move up or Move down button in the question matching `label`, by its name. */
  function moveButton(label: string | RegExp, option: string, direction: 'up' | 'down'): Locator {
    const escaped = option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return questionLocator(label)
      .first()
      .getByRole('button', { name: new RegExp(`^Move ${escaped} ${direction}, `) });
  }

  const multilingual = createMultilingualTextField(page);
  const navMenu = createNavMenu(page);
  const geometry = createPageGeometry(page);
  const identity = page.getByTestId(testIds.contestant.profile.identity);
  /** The containers of an organization's two multilingual fields. */
  const nameField = page.getByTestId(testIds.contestant.profile.name);
  const shortNameField = page.getByTestId(testIds.contestant.profile.shortName);
  const firstNameInput = page.getByTestId(testIds.contestant.profile.firstName);
  const lastNameInput = page.getByTestId(testIds.contestant.profile.lastName);
  const colorField = page.getByTestId(testIds.contestant.profile.color);
  const colorHexInput = page.getByTestId(testIds.contestant.profile.colorHex);
  const submitButton = page.getByTestId(testIds.contestant.profile.submit);
  const saveMessage = page.getByTestId(testIds.contestant.profile.saveMessage);
  const imageField = page.getByTestId(testIds.contestant.profile.imageUpload);
  /** The thumbnail of the image field, shown while the field holds an image. */
  const imageThumbnail = imageField.getByTestId(testIds.shared.inputImagePreview);
  const imageRemoveButton = page.getByTestId(testIds.contestant.profile.imageRemove);

  /**
   * Wait until the entity's data is on the page. The identity section's `data-entity-loaded` attribute reads `true` once the page's store holds the entity, which is after the page has hydrated: an edit made before that reaches no handler and is lost.
   */
  async function expectEntityLoaded(): Promise<void> {
    await expect(identity).toHaveAttribute('data-entity-loaded', 'true', { timeout: TIMEOUTS.slowPage });
  }

  /** Fill a single-line field and leave it, which is when the page takes the value. */
  async function commit(field: Locator, text: string): Promise<void> {
    await expect(field).toBeEnabled({ timeout: TIMEOUTS.page });
    await field.fill(text);
    await field.blur();
  }

  /** Assert that every rendered field of `container` is disabled, or that every one is enabled. */
  async function expectFieldsDisabled(container: Locator, disabled: boolean): Promise<void> {
    await expect(container.getByRole('textbox', { disabled }).first()).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(container.getByRole('textbox', { disabled: !disabled })).toHaveCount(0);
  }

  /**
   * Assert that a single-line field fits its row: the control and the label above it lie wholly inside the row, the control lies inside the viewport, and the label shows its whole text. The row clips what does not fit instead of widening the page, so a control pushed out of it, or a label running over it, leaves the page's width as it was.
   * @param control - The row's labelled control.
   * @param what - What the row is, for the failure messages.
   * @throws If the control has no `id`, by which its label names it.
   */
  async function expectRowFits(control: Locator, what: string): Promise<void> {
    await expect(control).toBeVisible({ timeout: TIMEOUTS.page });
    const id = await control.getAttribute('id');
    if (!id) throw new Error(`contestantProfilePage: the control of ${what} has no id`);
    // reason: the row's label is a `<label>` element, which has no role and carries no test id, and the row holds that label's parent and has neither; the label is the one that names the control by its id, and the row is reached by the parent axis.
    // eslint-disable-next-line playwright/no-restricted-locators
    const label = page.locator(`label[for="${id}"]`);
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    const row = label.locator('xpath=../..');
    await geometry.expectInside(control, row, `the control in ${what}`);
    await geometry.expectInside(label, row, `the label in ${what}`);
    await geometry.expectNoOverlap(control, label, `the control and the label of ${what}`);
    await geometry.expectWithinViewportWidth(control, `the control of ${what}`);
    await geometry.expectShowsWholeText(label, `the label of ${what}`);
  }

  return {
    /**
     * Open the profile of the one entity the session's user edits, and wait until the entity's data is on the page.
     *
     * @param locale - The locale to open it in, English by default.
     */
    async open(locale = 'en'): Promise<void> {
      await page.goto(localePath(locale) + buildEntityLessRoute({ route: 'ContestantAppProfile', locale }));
      await expectEntityLoaded();
      await expectDocumentLocale(page, locale);
    },

    /**
     * Wait until the entity's data is on the page, which the page says only once it runs in the browser: for a profile another fixture opened, before a step that needs the page's own handlers.
     */
    async expectLoaded(): Promise<void> {
      await expectEntityLoaded();
    },

    /**
     * Reload the page, and wait until the entity's data is on it again. Whatever was edited and not saved is gone afterwards, the names, the colour and the logo included.
     */
    async reload(): Promise<void> {
      await page.reload();
      await expectEntityLoaded();
    },

    /**
     * Assert that the profile shows nothing of the entity's nominations. The identity section is awaited first until it says the entity's data is loaded, which is when the store that holds the entity's nominations is filled; only then is the page read for a nomination's constituency and its election symbol, which the nominations view shows and the profile does not.
     */
    async expectNoNominationsSection(): Promise<void> {
      await expectEntityLoaded();
      await expect(page.getByTestId(testIds.contestant.nominations.constituency)).toHaveCount(0);
      await expect(page.getByTestId(testIds.contestant.nominations.electionSymbol)).toHaveCount(0);
    },

    /**
     * Assert that the identity section is shown for an entity of `entityType`, with its name fields in `nameState`.
     */
    async expectIdentity(props: { entityType: ServedEntityType; nameState: ProfileNameState }): Promise<void> {
      await expect(identity).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(identity).toHaveAttribute('data-entity-type', props.entityType);
      await expect(identity).toHaveAttribute('data-name-state', props.nameState);
    },

    /**
     * Assert that the sentence saying whether the name can be changed is shown, or that the identity section holds none.
     */
    async expectNameNote(present: boolean): Promise<void> {
      await expect(identity).toBeVisible({ timeout: TIMEOUTS.page });
      const note = identity.getByTestId(testIds.contestant.profile.nameNote);
      if (present) await expect(note).toBeVisible();
      else await expect(note).toHaveCount(0);
    },

    /**
     * Enter an organization's name in one locale. A locale other than the displayed and the required one has a field only after `expandNameTranslations`.
     */
    async fillName(locale: string, text: string): Promise<void> {
      await expect(multilingual.localeField(nameField, locale)).toBeEnabled({ timeout: TIMEOUTS.page });
      await multilingual.setLocaleValue(nameField, locale, text);
    },

    /**
     * Enter an organization's short name in one locale. A locale other than the displayed one has a field only after `expandNameTranslations`.
     */
    async fillShortName(locale: string, text: string): Promise<void> {
      await expect(multilingual.localeField(shortNameField, locale)).toBeEnabled({ timeout: TIMEOUTS.page });
      await multilingual.setLocaleValue(shortNameField, locale, text);
    },

    /**
     * Assert the value one locale's field of an organization's name shows. An empty string is a field with no entry.
     */
    async expectName(locale: string, text: string): Promise<void> {
      await expect(multilingual.localeField(nameField, locale)).toHaveValue(text, { timeout: TIMEOUTS.page });
    },

    /**
     * Assert the value one locale's field of an organization's short name shows.
     */
    async expectShortName(locale: string, text: string): Promise<void> {
      await expect(multilingual.localeField(shortNameField, locale)).toHaveValue(text, { timeout: TIMEOUTS.page });
    },

    /**
     * Assert that every rendered field of an organization's name and short name is disabled.
     */
    async expectNamesLocked(): Promise<void> {
      await expectFieldsDisabled(nameField, true);
      await expectFieldsDisabled(shortNameField, true);
    },

    /**
     * Assert that every rendered field of an organization's name and short name is enabled.
     */
    async expectNamesEditable(): Promise<void> {
      await expectFieldsDisabled(nameField, false);
      await expectFieldsDisabled(shortNameField, false);
    },

    /**
     * Show every locale's field of an organization's name and of its short name.
     */
    async expandNameTranslations(): Promise<void> {
      await expect(nameField).toBeVisible({ timeout: TIMEOUTS.page });
      await multilingual.openTranslations(nameField);
      await multilingual.openTranslations(shortNameField);
    },

    /**
     * Show every locale's field of the multilingual question whose displayed label matches `label`.
     */
    async openQuestionTranslations(label: string | RegExp): Promise<void> {
      await multilingual.openTranslations(questionLocator(label).first());
    },

    /**
     * Assert that an organization's name carries the required badge, or that it carries none. The badge is read by its screen-reader text in the locale `open` uses; the line under the field that names the required language begins with the same word and is not the badge.
     */
    async expectNameRequiredBadge(present: boolean): Promise<void> {
      await expect(nameField).toBeVisible({ timeout: TIMEOUTS.page });
      if (present) await expect(nameField).toContainText(REQUIRED_BADGE_TEXT);
      else await expect(nameField).not.toContainText(REQUIRED_BADGE_TEXT);
    },

    /**
     * Enter a candidate's first name.
     */
    async fillFirstName(text: string): Promise<void> {
      await commit(firstNameInput, text);
    },

    /**
     * Enter a candidate's last name.
     */
    async fillLastName(text: string): Promise<void> {
      await commit(lastNameInput, text);
    },

    /**
     * Assert the values a candidate's two name inputs show.
     */
    async expectPersonNames(firstName: string, lastName: string): Promise<void> {
      await expect(firstNameInput).toHaveValue(firstName, { timeout: TIMEOUTS.page });
      await expect(lastNameInput).toHaveValue(lastName, { timeout: TIMEOUTS.page });
    },

    /**
     * Assert that a candidate's two name inputs are enabled.
     */
    async expectPersonNamesEditable(): Promise<void> {
      await expect(firstNameInput).toBeEnabled({ timeout: TIMEOUTS.page });
      await expect(lastNameInput).toBeEnabled({ timeout: TIMEOUTS.page });
    },

    /**
     * Commit a colour to the hex field. The field shows the colour as lowercase `#rrggbb` afterwards.
     */
    async setColor(hex: string): Promise<void> {
      await commit(colorHexInput, hex);
    },

    /**
     * Empty the hex field, which is how a colour is removed.
     */
    async clearColor(): Promise<void> {
      await commit(colorHexInput, '');
    },

    /**
     * Assert the value the hex field shows. An empty string is no colour.
     */
    async expectColor(hex: string): Promise<void> {
      await expect(colorHexInput).toHaveValue(hex, { timeout: TIMEOUTS.page });
    },

    /**
     * Commit a text that is not a colour to the hex field. The field keeps the text and shows its error.
     */
    async typeInvalidColor(text: string): Promise<void> {
      await commit(colorHexInput, text);
    },

    /**
     * Assert that the colour field shows its error and that the hex field is marked invalid.
     */
    async expectColorError(): Promise<void> {
      await expect(colorField.getByTestId(testIds.shared.inputError)).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(colorHexInput).toHaveAttribute('aria-invalid', 'true');
    },

    /**
     * Assert that the page is no wider than its viewport.
     */
    async expectFitsViewport(): Promise<void> {
      await geometry.expectNoHorizontalOverflow();
    },

    /**
     * Assert that the colour field's two controls fit its row: the hex field lies wholly inside the row and the picker inside the hex field, in the room its text leaves at the end; neither overlaps the field's label, and the picker is a pointer target of full size. The row clips what does not fit instead of widening the page, so a control pushed out of it leaves the page's width as it was.
     *
     * The picker is measured in place of the wrapper that shows its swatch and its focus ring: the picker fills that wrapper edge to edge, so the two have one box.
     */
    async expectColorRowFits(): Promise<void> {
      await expect(colorHexInput).toBeVisible({ timeout: TIMEOUTS.page });
      // reason: the field's label is a `<label>` element, which has no role and carries no test id, and the row holds that label's parent and has neither; the label is the one `<label>` inside the field's container, and the row is reached by the parent axis.
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      const label = colorField.locator('label');
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      const row = label.locator('xpath=../..');
      const picker = colorField.getByLabel(COLOR_PICKER_NAME);
      await geometry.expectInside(colorHexInput, row, 'the hex field in the colour row');
      await geometry.expectNoOverlap(colorHexInput, label, "the hex field and the colour field's label");
      await geometry.expectNoOverlap(picker, label, "the colour picker and the colour field's label");
      await geometry.expectInside(picker, colorHexInput, 'the colour picker in the hex field');
      const pickerWidth = (await picker.boundingBox())!.width;
      const endPadding = await colorHexInput.evaluate((element) =>
        parseFloat(getComputedStyle(element).paddingInlineEnd)
      );
      expect(endPadding, "the hex field's text ends before the colour picker").toBeGreaterThanOrEqual(pickerWidth);
      await geometry.expectAtLeast(picker, MIN_TARGET_SIZE, MIN_TARGET_SIZE, 'the colour picker');
    },

    /**
     * Assert that the row of a locked info question fits: its control lies inside the row and the viewport, under its label, and the label shows its whole text. The question's name is the row's label, and a name is as long as its author made it.
     * @param label - The question's displayed name, or a pattern for it.
     */
    async expectLockedInfoRowFits(label: string | RegExp): Promise<void> {
      await expectRowFits(identity.getByLabel(label), 'the row of the locked info question');
    },

    /**
     * Assert that the rows of a candidate's two name inputs fit: each input lies inside its row and the viewport, under its label, and the label shows its whole text.
     */
    async expectPersonNameRowsFit(): Promise<void> {
      await expectRowFits(firstNameInput, "the first name's row");
      await expectRowFits(lastNameInput, "the last name's row");
    },

    /**
     * Assert that the profile holds no colour field at all. The identity section is awaited first, so that an absent field is not that of a page still loading.
     */
    async expectNoColorField(): Promise<void> {
      await expect(identity).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(page.getByTestId(testIds.contestant.profile.color)).toHaveCount(0);
    },

    /**
     * Choose an image file for the entity's image field: an organization's logo or a candidate's portrait.
     */
    async uploadLogo(path: string): Promise<void> {
      await this.uploadPortrait({ path });
    },

    /**
     * Assert that the image field shows an image.
     */
    async expectLogo(): Promise<void> {
      await expect(imageThumbnail).toBeVisible({ timeout: TIMEOUTS.page });
    },

    /**
     * Press the image field's thumbnail, and wait for the dialog that shows the image large.
     */
    async openImageLarge(): Promise<void> {
      await imageField.getByTestId(testIds.shared.inputImageOpen).click();
      await expect(imageField.getByRole('dialog').getByRole('img')).toBeVisible({ timeout: TIMEOUTS.page });
    },

    /**
     * Press the button that edits the image field's image, and wait for the image editor's dialog.
     */
    async openImageEditor(): Promise<void> {
      await imageField.getByTestId(testIds.shared.inputImageEdit).click();
      await expect(imageField.getByTestId(testIds.shared.inputImageEditor)).toBeVisible({ timeout: TIMEOUTS.page });
    },

    /**
     * In the open image editor of a logo, turn on the switch that takes the background away, and wait for the controls it shows.
     */
    async takeImageBackgroundAway(): Promise<void> {
      await imageField.getByTestId(testIds.shared.inputImageEditorBackground).check();
      await expect(imageField.getByTestId(testIds.shared.inputImageEditorEnclosed)).toBeVisible({
        timeout: TIMEOUTS.page
      });
    },

    /**
     * The address of the image the image field shows, read from its thumbnail once it is shown. A caller holds it to ask for the stored object later, and never writes it to a log.
     * @throws If the thumbnail carries no address.
     */
    async shownImageUrl(): Promise<string> {
      await expect(imageThumbnail).toBeVisible({ timeout: TIMEOUTS.page });
      const src = await imageThumbnail.getAttribute('src');
      if (!src) throw new Error('contestantProfilePage: the image field shows an image with no address');
      return src;
    },

    /**
     * Assert that the button that removes the entity's image lies inside the image field, wholly to the right of the thumbnail and overlapping it vertically, and that it is a pointer target of full size.
     * @throws If the button or the thumbnail has no box.
     */
    async expectRemoveBesideThumbnail(): Promise<void> {
      await geometry.expectInside(imageRemoveButton, imageField, 'the remove button in the image field');
      await expect(imageField.getByTestId(testIds.contestant.profile.imageRemove)).toBeVisible();
      await expect(imageThumbnail).toBeVisible({ timeout: TIMEOUTS.page });
      const remove = await imageRemoveButton.boundingBox();
      const thumbnail = await imageThumbnail.boundingBox();
      if (!remove || !thumbnail)
        throw new Error('contestantProfilePage: the remove button or the thumbnail has no box');
      expect(remove.x, "the remove button's left edge, at or right of the thumbnail").toBeGreaterThanOrEqual(
        thumbnail.x + thumbnail.width
      );
      const overlap =
        Math.min(remove.y + remove.height, thumbnail.y + thumbnail.height) - Math.max(remove.y, thumbnail.y);
      expect(overlap, 'how far the remove button and the thumbnail overlap vertically').toBeGreaterThan(0);
      await geometry.expectAtLeast(imageRemoveButton, MIN_TARGET_SIZE, MIN_TARGET_SIZE, 'the remove button');
    },

    /**
     * Press the button that removes the entity's image, and wait until the image field shows no image.
     */
    async removeImage(): Promise<void> {
      await expect(imageRemoveButton).toBeEnabled({ timeout: TIMEOUTS.page });
      await imageRemoveButton.click();
      await expect(imageThumbnail).toHaveCount(0, { timeout: TIMEOUTS.page });
    },

    /**
     * Assert, once the entity's data is on the page, that the image field shows no image and that nothing offers to remove one.
     */
    async expectNoImage(): Promise<void> {
      await expectEntityLoaded();
      await expect(imageThumbnail).toHaveCount(0);
      await expect(imageRemoveButton).toHaveCount(0);
    },

    /**
     * Press Save and wait for the outcome the caller names: `navigation` for a save that leaves the profile page, `message` for one that stays and puts a message into the message region.
     */
    async save(opts: { expect: 'navigation' | 'message' }): Promise<void> {
      await expect(submitButton).toBeEnabled({ timeout: TIMEOUTS.page });
      await submitButton.click();
      if (opts.expect === 'navigation') {
        await expectLeftAfterSave();
      } else {
        // Every write of the save can come before the message.
        await expect(saveMessage).toHaveAttribute('data-outcome', /.+/, { timeout: PROFILE_SAVE_TIMEOUT });
      }
    },

    /**
     * Press Save where the save is expected to stay on the page and read the list of the user's entities again, and assert that the page lived through that read: the request for the loads' data was answered, the Save button left its saving state, which it does only once the read has been applied, and the identity section and the message region are the very elements they were before the click. A page that had been taken down and rendered again would hold new elements, and an empty message region.
     */
    async saveThroughReread(): Promise<void> {
      await expect(submitButton).toBeEnabled({ timeout: TIMEOUTS.page });
      const mark = { property: KEPT_ELEMENT_PROPERTY, value: `kept-${Date.now()}` };
      const setMark = (element: Element, { property, value }: typeof mark): void => {
        (element as unknown as Record<string, string>)[property] = value;
      };
      const readMark = (element: Element, property: string): string | undefined =>
        (element as unknown as Record<string, string | undefined>)[property];
      await identity.evaluate(setMark, mark);
      await saveMessage.evaluate(setMark, mark);

      // The re-read follows the save's writes: the other properties', the names', then the loads' data.
      const reread = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith(LOAD_DATA_REQUEST), {
        timeout: PROFILE_SAVE_TIMEOUT
      });
      await submitButton.click();
      await reread;
      await expect(saveMessage).toHaveAttribute('data-outcome', /.+/, { timeout: TIMEOUTS.slowPage });
      await expect(submitButton).toBeEnabled({ timeout: TIMEOUTS.slowPage });
      expect(
        await identity.evaluate(readMark, mark.property),
        'the identity section is the element it was before the save'
      ).toBe(mark.value);
      expect(
        await saveMessage.evaluate(readMark, mark.property),
        'the message region is the element it was before the save'
      ).toBe(mark.value);
    },

    /**
     * Assert that the Save button reads as one that continues or as one that returns. The label is read in English, so the page is one opened in that locale.
     */
    async expectSubmitLabel(kind: ProfileSubmitLabel): Promise<void> {
      await expect(submitButton).toHaveText(SUBMIT_LABEL_TEXT[kind], { timeout: TIMEOUTS.page });
    },

    /**
     * Assert the outcome the message region carries, and that it shows a message.
     */
    async expectSaveMessage(outcome: ProfileSaveOutcome): Promise<void> {
      await expect(saveMessage).toHaveAttribute('data-outcome', outcome, { timeout: TIMEOUTS.page });
      await expect(saveMessage).not.toBeEmpty();
      if (outcome === 'changed') await expect(saveMessage.getByTestId(testIds.contestant.save.changed)).toBeVisible();
    },

    /**
     * Assert that Save is marked unavailable but stays in the Tab order, and that the sentence above it, which is its description, names the question matching `label`, whose field holds an entry it refused.
     * @param label - The question's displayed label, as the sentence quotes it.
     */
    async expectSaveBlockedBy(label: string | RegExp): Promise<void> {
      const reason = page.getByTestId(testIds.contestant.profile.saveReason);
      await expect(reason).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(reason).toContainText(label, { timeout: TIMEOUTS.page });
      await expect(submitButton).toBeDisabled({ timeout: TIMEOUTS.page });
      await expect(submitButton).toHaveAttribute('aria-disabled', 'true');
      await expect(submitButton).not.toHaveAttribute('disabled');
      const sentence = ((await reason.textContent()) ?? '').replace(/\s+/g, ' ').trim();
      // The reason comes first; a note the page also describes Save by may follow it.
      await expect(submitButton).toHaveAccessibleDescription(new RegExp(`^${escapeRegExp(sentence)}`), {
        timeout: TIMEOUTS.page
      });
    },

    /**
     * Press the unavailable Save from the keyboard, as a user who tabbed to it does, and assert that the page stays, stores nothing, and moves focus to the field of the question matching `label`.
     * @param label - The question's displayed label.
     */
    async pressBlockedSave(label: string | RegExp): Promise<void> {
      const address = page.url();
      await submitButton.focus();
      await expect(submitButton).toBeFocused({ timeout: TIMEOUTS.page });
      await page.keyboard.press('Enter');
      await expect(this.getQuestionField(label)).toBeFocused({ timeout: TIMEOUTS.page });
      expect(page.url()).toBe(address);
    },

    /**
     * Assert that keyboard focus is on the Save button.
     */
    async expectSaveFocused(): Promise<void> {
      await expect(submitButton).toBeFocused({ timeout: TIMEOUTS.page });
    },

    /**
     * Try to leave the profile through the menu's home item while something is unsaved, and answer the question the page then asks. Asserts that the page raised one native confirm and nothing else, and what followed: after `stay` the page is still the profile, after `leave` it is not.
     */
    async leaveThroughMenu(opts: { answer: 'stay' | 'leave' }): Promise<void> {
      const raised: Array<string> = [];
      const answer = async (dialog: Dialog): Promise<void> => {
        raised.push(dialog.type());
        if (opts.answer === 'leave') await dialog.accept();
        else await dialog.dismiss();
      };
      page.on('dialog', answer);
      try {
        await navMenu.openMobileNav();
        await navMenu.menu.getByTestId(testIds.contestant.nav.home).click();
        await expect.poll(() => raised, { timeout: TIMEOUTS.page }).toEqual(['confirm']);
        // An item closes the menu when it is activated, whether or not the navigation goes ahead.
        await expect(navMenu.menu).toBeHidden({ timeout: TIMEOUTS.page });
        if (opts.answer === 'leave') {
          await expect(page).toHaveURL(contestantUrlOutsideRe('/profile'), { timeout: TIMEOUTS.slowPage });
        } else {
          await expect(page).toHaveURL(contestantUrlRe('/profile'));
        }
      } finally {
        page.off('dialog', answer);
      }
    },

    /**
     * Upload an image via the file chooser triggered by the profile-image-upload button. When `expectError` is supplied, additionally assert the matching error message is rendered on the shared `input-error` node scoped inside the profile-image-upload container.
     *
     * The click target's handler exists only after hydration, so the method waits for the entity-loaded signal first.
     */
    async uploadPortrait(opts: { path: string; expectError?: 'invalidFile' | 'oversizeFile' }): Promise<void> {
      await expectEntityLoaded();
      const fileChooserPromise = page.waitForEvent('filechooser');
      await imageField.getByTestId(testIds.shared.inputImageUpload).click();
      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(opts.path);
      if (opts.expectError !== undefined) {
        // The error message is Input.svelte's own shared <ErrorMessage>, so it MUST be scoped to this instance: `input-error` unqualified would match any Input in error anywhere on the page. Chaining it inside the portrait Input's own container testid is what makes it address the portrait upload and nothing else.
        const errMessage = page
          .getByTestId(testIds.contestant.profile.imageUpload)
          .getByTestId(testIds.shared.inputError);
        await expect(errMessage).toBeVisible();
        await expect(errMessage).toContainText(IMAGE_ERROR_CONTAINS[opts.expectError]);
      }
    },

    /**
     * Assert the static-info fields render the expected values.
     * Each field is optional — only the supplied fields are checked.
     */
    async expectStaticInfo(props: { name?: string }): Promise<void> {
      if (props.name !== undefined) {
        // `profile-first-name` is on the <input> element itself, which is enabled for an unconfirmed candidate and disabled for a confirmed one.
        // An <input>'s value lives in its `value` property, NOT its text content, so `toContainText` always sees "" — use `toHaveValue`, the Playwright-canonical assertion for form-control values.
        await expect.soft(firstNameInput).toHaveValue(props.name);
      }
    },

    /**
     * Return the Locator for the question wrapper matching `label`.
     */
    getQuestion(label: string | RegExp): Locator {
      return questionLocator(label);
    },

    /**
     * Assert every label in `labels` is rendered inside a profile-info-item.
     */
    async expectQuestionsVisible(labels: Array<string | RegExp>): Promise<void> {
      for (const label of labels) {
        await expect(questionLocator(label).first()).toBeVisible();
      }
    },

    /**
     * Select each of `options`, in order, in the combobox of the multiple-choice question matching `label`, waiting for each to be listed as selected. The combobox opens its list of the options not yet selected when it is clicked, and is emptied after each selection. Once nothing more can be added, a note takes its place.
     */
    async selectOptions(label: string | RegExp, options: Array<string>): Promise<void> {
      const q = questionLocator(label).first();
      const combobox = q.getByRole('combobox');
      for (const option of options) {
        await combobox.click();
        const list = q.getByRole('listbox');
        await expect(list).toBeVisible({ timeout: TIMEOUTS.page });
        await list.getByRole('option', { name: option, exact: true }).click();
        await expect(q.getByTestId(testIds.shared.inputOptionSelected).filter({ hasText: option })).toHaveCount(1);
        const endNote = q.getByTestId(testIds.shared.inputOptionEnd);
        await expect(combobox.or(endNote)).toBeVisible();
        if (!(await endNote.isVisible())) await expect(combobox).toHaveValue('');
      }
    },

    /**
     * Assert the selected options of the question matching `label`, in the order shown.
     */
    async expectSelectedOrder(label: string | RegExp, options: Array<string>): Promise<void> {
      await expect(questionLocator(label).first().getByTestId(testIds.shared.inputOptionSelected)).toHaveText(options, {
        timeout: TIMEOUTS.page
      });
    },

    /**
     * Press a selected option's Move up or Move down button in the question matching `label`: by a click, or by focusing it and pressing Enter.
     */
    async moveOption(
      label: string | RegExp,
      option: string,
      direction: 'up' | 'down',
      opts: { by: 'pointer' | 'keyboard' }
    ): Promise<void> {
      const button = moveButton(label, option, direction);
      await expect(button).toBeEnabled();
      if (opts.by === 'pointer') {
        await button.click();
      } else {
        await button.focus();
        await button.press('Enter');
      }
    },

    /**
     * Assert that focus is on a selected option's Move up or Move down button in the question matching `label`.
     */
    async expectMoveFocused(label: string | RegExp, option: string, direction: 'up' | 'down'): Promise<void> {
      await expect(moveButton(label, option, direction)).toBeFocused();
    },

    /**
     * Assert what the live region of the additions, removals and moves of the question matching `label` says.
     */
    async expectMoveAnnounced(label: string | RegExp, text: string): Promise<void> {
      await expect(questionLocator(label).first().getByTestId(testIds.shared.inputOptionStatus)).toHaveText(text);
    },

    /**
     * Assert that the question matching `label` offers no Move up and no Move down button.
     */
    async expectNoMoveButtons(label: string | RegExp): Promise<void> {
      const q = questionLocator(label).first();
      await expect(q.getByTestId(testIds.shared.inputOptionSelected).first()).toBeVisible();
      await expect(q.getByTestId(testIds.shared.inputOptionMoveUp)).toHaveCount(0);
      await expect(q.getByTestId(testIds.shared.inputOptionMoveDown)).toHaveCount(0);
    },

    /**
     * Assert that each selected row of the question matching `label`, with its Move up, Move down and Deselect buttons, lies inside the question's item and the viewport, and that the page is no wider than its viewport.
     */
    async expectSelectedRowsFit(label: string | RegExp): Promise<void> {
      const q = questionLocator(label).first();
      const selected = q.getByTestId(testIds.shared.inputOptionSelected);
      const count = await selected.count();
      expect(count, 'the question should list selected options').toBeGreaterThan(1);
      for (let i = 0; i < count; i += 1) {
        // reason: the selected row is the label's parent, which has no role and carries no test id; it is reached by the parent axis.
        // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
        const row = selected.nth(i).locator('xpath=..');
        const what = `selected row ${i + 1}`;
        await geometry.expectInside(
          row.getByTestId(testIds.shared.inputOptionMoveUp),
          row,
          `the Move up button of ${what}`
        );
        await geometry.expectInside(
          row.getByTestId(testIds.shared.inputOptionMoveDown),
          row,
          `the Move down button of ${what}`
        );
        await geometry.expectInside(
          row.getByRole('button', { name: /^Deselect / }),
          row,
          `the Deselect button of ${what}`
        );
        await geometry.expectInside(row, q, what);
        await geometry.expectWithinViewportWidth(row, what);
      }
      await geometry.expectNoHorizontalOverflow();
    },

    /**
     * Type `text` into the field of the displayed locale of the question matching `label`, key by key, without leaving the field.
     */
    async typeIntoQuestion(label: string | RegExp, text: string): Promise<void> {
      const field = questionLocator(label).first().getByRole('textbox').first();
      await expect(field).toBeEditable({ timeout: TIMEOUTS.page });
      await field.click();
      await page.keyboard.type(text);
    },

    /**
     * Assert what the status line of the question matching `label` says, by its state.
     */
    async expectAutosaveStatus(
      label: string | RegExp,
      status: 'saving' | 'saved' | 'failed' | 'changed'
    ): Promise<void> {
      await expect(questionLocator(label).first().getByTestId(testIds.contestant.autosaveStatus)).toHaveAttribute(
        'data-status',
        status,
        { timeout: PROFILE_SAVE_TIMEOUT }
      );
    },

    /**
     * Press the button the status line of the question matching `label` offers while it says `changed`, which saves the text again.
     */
    async saveAutosaveAgain(label: string | RegExp): Promise<void> {
      const button = questionLocator(label).first().getByTestId(testIds.contestant.autosaveSaveAgain);
      await expect(button).toBeEnabled({ timeout: TIMEOUTS.page });
      await button.click();
    },

    /**
     * Assert the text the field of the displayed locale of the question matching `label` shows.
     */
    async expectQuestionText(label: string | RegExp, text: string): Promise<void> {
      await expect(questionLocator(label).first().getByRole('textbox').first()).toHaveValue(text, {
        timeout: TIMEOUTS.page
      });
    },

    /**
     * Leave the page through the menu's home item, and assert that the entity's home is reached. A question about unsaved changes fails the step.
     */
    async leaveThroughMenuUnasked(): Promise<void> {
      const raised: Array<string> = [];
      const record = async (dialog: Dialog): Promise<void> => {
        raised.push(dialog.type());
        await dialog.dismiss();
      };
      page.on('dialog', record);
      try {
        await navMenu.openMobileNav();
        await navMenu.menu.getByTestId(testIds.contestant.nav.home).click();
        await expect(page).toHaveURL(contestantUrlOutsideRe('/profile'), { timeout: TIMEOUTS.slowPage });
        expect(raised, 'leaving the page should ask nothing').toEqual([]);
      } finally {
        page.off('dialog', record);
      }
    },

    /**
     * Assert the category sections of the editable info questions, in their order: one per group, each named by its heading, its heading's text the group's name, and the questions inside it exactly the group's, in order.
     */
    async expectInfoCategoryGroups(groups: Array<{ name: string; questions: Array<RegExp> }>): Promise<void> {
      const sections = page.getByTestId(testIds.contestant.profile.infoCategory);
      await expect(sections).toHaveCount(groups.length, { timeout: TIMEOUTS.page });
      for (const [i, group] of groups.entries()) {
        const section = sections.nth(i);
        await expect(section.getByTestId(testIds.contestant.profile.infoCategoryHeading)).toHaveText(group.name);
        await expect(section).toHaveAccessibleName(group.name);
        const items = section.getByTestId(testIds.contestant.profile.infoItem);
        await expect(items).toHaveCount(group.questions.length);
        for (const [j, label] of group.questions.entries()) {
          await expect(items.nth(j)).toContainText(label);
        }
      }
    },

    /**
     * Assert that the profile shows no category section and no category heading.
     */
    async expectNoInfoCategoryHeadings(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.profile.infoCategory)).toHaveCount(0);
      await expect(page.getByTestId(testIds.contestant.profile.infoCategoryHeading)).toHaveCount(0);
    },

    /**
     * Assert NO profile-info-item matches any of `labels`.
     */
    async expectQuestionsAbsent(labels: Array<string | RegExp>): Promise<void> {
      for (const label of labels) {
        await expect.soft(questionLocator(label)).toHaveCount(0);
      }
    },

    /**
     * Assert the question matching `label` carries a required marker.
     * The marker is the screen-reader-only span `Input.svelte` renders in its warning-coloured required badge. Its text is asserted whole against the English value of `common.required`, `Required`, so a different English value or a raw key fails it.
     */
    async expectRequiredBadge(label: string | RegExp): Promise<void> {
      const q = questionLocator(label).first();
      // reason: Input.svelte gives the required badge no testid and no role; the badge's `.text-warning` container and its `.sr-only` text span are the only hooks. Structural and locale-stable — the selector names no user-facing string.
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      const marker = q.locator('.text-warning > .sr-only').first();
      await expect(marker).toHaveText('Required');
    },

    /**
     * Locate the question matching `label` and fill its inner editable control. Descends to the first `textbox` OR `spinbutton` inside the wrapper: text / longText / link / date questions render `role=textbox`, but a **number** question is `<input type="number">` → `role=spinbutton`.
     * Matching only `textbox` made `.fill()` on a number question hang until the full per-test timeout (the locator never resolved); `.or()` covers both roles.
     *
     * Fail-fast: assert the control is visible (bounded by the expect timeout) BEFORE filling. A never-resolving locator would otherwise let `.fill()` burn the entire per-test timeout; the bounded assertion surfaces the real cause in seconds with a clear message.
     */
    async fillQuestion(label: string | RegExp, value: string): Promise<void> {
      const q = questionLocator(label).first();
      const editable = q.getByRole('textbox').or(q.getByRole('spinbutton')).first();
      await expect(editable).toBeVisible();
      await editable.fill(value);
    },

    /**
     * Fill the editable control of the question matching `label` and leave it, which is when the page takes the value into the entity's draft. What the page shows of the draft, the Save button's label included, follows this step and not `fillQuestion` alone.
     */
    async commitQuestion(label: string | RegExp, value: string): Promise<void> {
      const q = questionLocator(label).first();
      await commit(q.getByRole('textbox').or(q.getByRole('spinbutton')).first(), value);
    },

    /**
     * Locate the editable control of the question matching `label`: the control {@link commitQuestion} fills. Nothing is asserted.
     */
    getQuestionField(label: string | RegExp): Locator {
      const q = questionLocator(label).first();
      return q.getByRole('textbox').or(q.getByRole('spinbutton')).first();
    },

    /**
     * Assert the value the question matching `label` shows in its editable control.
     */
    async expectQuestionValue(label: string | RegExp, value: string): Promise<void> {
      const q = questionLocator(label).first();
      await expect(q.getByRole('textbox').or(q.getByRole('spinbutton')).first()).toHaveValue(value, {
        timeout: TIMEOUTS.page
      });
    },

    /**
     * Assert that the profile holds no question matching `label`. Call it on a profile whose own questions are shown, so that an absent question is not that of a page still loading.
     */
    async expectQuestionNotAsked(label: string | RegExp): Promise<void> {
      await expect(questionLocator(label)).toHaveCount(0, { timeout: TIMEOUTS.page });
    },

    /**
     * Fill a multipleText (row-list) info question matching `label` with `values`, one row per value. Mirrors `fillQuestion`'s label-locate idiom, then drives the row list:
     *  - Row 0 pre-renders (the component pads to a floor of >= 1 row), so it is filled in place.
     *  - Each subsequent value needs a fresh row: click the `multiple-text-add` control until a row exists at the target index, then fill it.
     *
     * Row inputs and the add control are located via testIds constants only (no raw `multiple-text-*` selector literals — selector-catalogue rule).
     *
     * Fail-fast: assert the target row is visible (bounded by the expect timeout) BEFORE filling, so a never-resolving locator surfaces the real cause in seconds instead of burning the full per-test timeout.
     */
    async fillMultipleTextQuestion(label: string | RegExp, values: Array<string>): Promise<void> {
      const q = questionLocator(label).first();
      await expect(q).toBeVisible();
      const rows = q.getByTestId(testIds.voter.questions.multipleTextRow);
      const addButton = q.getByTestId(testIds.voter.questions.multipleTextAdd);
      for (let i = 0; i < values.length; i++) {
        // Ensure a row exists at index `i` (row 0 is pre-rendered by the floor).
        while ((await rows.count()) <= i) {
          await expect(addButton).toBeEnabled();
          await addButton.click();
        }
        const row = rows.nth(i);
        await expect(row).toBeVisible();
        await row.fill(values[i]);
      }
    },

    /**
     * Click profile-submit (variant="main"). Caller asserts the post-submit navigation target separately.
     *
     * Fail-fast: assert the button is enabled (bounded by the expect timeout) BEFORE clicking. profile-submit is `disabled={!canSubmit}` where `canSubmit = status !== 'loading'` (profile/+page.svelte:96) — it is NOT gated on required-field completeness, so this is safe to assert even when the required field is empty. A `status` stuck on 'loading' would otherwise let `.click()` retry the disabled button until the full per-test timeout; the bounded assertion surfaces that in seconds.
     */
    async submit(): Promise<void> {
      const submitBtn = page.getByTestId(testIds.contestant.profile.submit);
      await expect(submitBtn).toBeEnabled();
      await submitBtn.click();
    },

    /**
     * Assert the profile-submit flow advances away from /profile (i.e., the submit was successful — the page navigates to the entity's home or to its questions page).
     */
    async expectSubmitMessage(): Promise<void> {
      await expectLeftAfterSave();
    }
  };
}

export type ContestantProfilePageFixture = ReturnType<typeof createContestantProfilePage>;
