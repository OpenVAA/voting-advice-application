/**
 * @file locales.spec.ts — perm-chain spec, one surface of the `perm-contestant-nominations` project.
 *
 * `locales:` is the editor and the nominations view at 320 px in each locale the application offers other than its default, English, which `phone.spec.ts` measures. A compiled locale the deployment does not offer is not served under its own prefix, so only the offered ones are measured. Each test loads every page at the URL of its locale, as a new document, and asserts at each that the page has no horizontal scroll and that no explanation, note, hint, error or heading is clipped: the election step, the constituency step, the details step as it opens, with a card in error and with a card removed, and the nominations view. Nothing is written: the error is a failed check and the removal is not saved.
 *
 * With `PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS` set, the Finnish and Swedish tests also write a full-page screenshot of each step to their output directory for the translation review; what they assert is the same either way.
 *
 * The dataset, the sessions, the order of the tests and the rigidity contract every spec of this folder keeps are described in `helpers.ts`.
 */

import { staticSettings } from '@openvaa/app-shared';
import { EDIT_CANDIDATE_LIST_CARD, EDIT_CANDIDATE_SEEDED_NOMINATION, NOTHING_ANSWERED } from './helpers';
import {
  clearWrittenNominations,
  expect,
  nominationsOf,
  setAnswers,
  startFrom,
  test
} from '../../../fixtures/contestant/perm-contestant-nominations';
import {
  EDIT_CANDIDATE_EDITOR,
  LIST_ELECTION_EXTERNAL_ID,
  LIST_ELECTION_NAME,
  NORTH_CONSTITUENCY_EXTERNAL_ID,
  NORTH_CONSTITUENCY_NAME
} from '../../../utils/permContestantNominationsData';
import { NARROW_PHONE, phoneUse } from '../../../utils/phoneViewports';
import { captureForTranslationReview } from '../../../utils/translationReviewShots';
import type { Page, TestInfo } from '@playwright/test';

/** The locales measured here: every locale the application offers but its default. */
const LOCALES: ReadonlyArray<string> = staticSettings.supportedLocales
  .filter(({ isDefault }) => !isDefault)
  .map(({ code }) => code);

/** The selection of the nominated candidate's one seeded nomination. */
const EDIT_CANDIDATE_SELECTION = Object.freeze({
  elections: [LIST_ELECTION_EXTERNAL_ID],
  constituencies: [NORTH_CONSTITUENCY_EXTERNAL_ID]
});

/** The locales the translation review is shown the editor in. Its screenshots of the editor are numbered after the entry flow's screens, which `translation-review-shots.spec.ts` captures as 01 to 18. */
const REVIEW_LOCALES: ReadonlyArray<string> = ['fi', 'sv'];

/**
 * Capture a step for the translation review when the run takes the review's screenshots and the test's locale is one the review covers; otherwise do nothing.
 */
async function captureForTranslationReviewIn(
  locale: string,
  page: Page,
  testInfo: TestInfo,
  name: string
): Promise<void> {
  if (REVIEW_LOCALES.includes(locale)) await captureForTranslationReview(page, testInfo, `${locale}/${name}`);
}

/** The name a seeded election or constituency is shown with in a locale: its Finnish name in Finnish, and its English name, the one it falls back to, in every other locale. */
function nameIn(names: { en: string; fi: string }, locale: string): string {
  return locale === 'fi' ? names.fi : names.en;
}

test.afterAll(async () => {
  await clearWrittenNominations();
});

test.describe('contestant-nominations: the editor and the view in every other locale, at 320 px', () => {
  test.use(phoneUse(NARROW_PHONE));
  test.use({ storageState: EDIT_CANDIDATE_EDITOR.storageStatePath });

  for (const locale of LOCALES) {
    test(
      `locales: the editor and the nominations view fit 320 px in ${locale}`,
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor, contestantNominationsPage, pageGeometry, page }, testInfo) => {
        const listCard = { election: nameIn(LIST_ELECTION_NAME, locale) };
        const shownListCard = {
          ...EDIT_CANDIDATE_LIST_CARD,
          ...listCard,
          constituency: nameIn(NORTH_CONSTITUENCY_NAME, locale)
        };
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);

        // The election step.
        await contestantNominationEditor.openStepInLocale(EDIT_CANDIDATE_EDITOR.grant, 'elections', locale);
        await contestantNominationEditor.expectStep('elections');
        await pageGeometry.expectNoHorizontalOverflow();
        await contestantNominationEditor.expectNothingClipped();
        await captureForTranslationReviewIn(locale, page, testInfo, '19-editor-elections');

        // The constituency step.
        await contestantNominationEditor.openStepInLocale(EDIT_CANDIDATE_EDITOR.grant, 'constituencies', locale, {
          elections: [LIST_ELECTION_EXTERNAL_ID]
        });
        await contestantNominationEditor.expectStep('constituencies');
        await pageGeometry.expectNoHorizontalOverflow();
        await contestantNominationEditor.expectNothingClipped();
        await captureForTranslationReviewIn(locale, page, testInfo, '20-editor-constituencies');

        // The details step as it opens: the party group with its legend.
        await contestantNominationEditor.openStepInLocale(
          EDIT_CANDIDATE_EDITOR.grant,
          'details',
          locale,
          EDIT_CANDIDATE_SELECTION
        );
        await contestantNominationEditor.expectStep('details');
        await contestantNominationEditor.expectCards([shownListCard]);
        await pageGeometry.expectNoHorizontalOverflow();
        await contestantNominationEditor.expectNothingClipped();
        await captureForTranslationReviewIn(locale, page, testInfo, '21-editor-details');

        // A card in error: "Other" chosen and no name typed, and the message above the main button.
        await contestantNominationEditor.chooseParent(listCard, 'other');
        await contestantNominationEditor.submit();
        await contestantNominationEditor.expectSaveMessage('invalid');
        await contestantNominationEditor.expectError(listCard, 'otherName');
        await pageGeometry.expectNoHorizontalOverflow();
        await contestantNominationEditor.expectNothingClipped();
        await captureForTranslationReviewIn(locale, page, testInfo, '22-editor-details-error');

        // A card removed: the line that says so, and Keep.
        await contestantNominationEditor.remove(listCard);
        await pageGeometry.expectNoHorizontalOverflow();
        await contestantNominationEditor.expectNothingClipped();
        await captureForTranslationReviewIn(locale, page, testInfo, '23-editor-details-removed');

        // Cancel leaves without asking and writes nothing. The nominations view, which nothing above has changed.
        await contestantNominationEditor.cancel();
        await contestantNominationsPage.openInLocale(EDIT_CANDIDATE_EDITOR.grant, locale);
        await contestantNominationsPage.expectCardCount(1);
        await contestantNominationsPage.expectFitsViewport();
        await contestantNominationEditor.expectNothingClipped();
        await captureForTranslationReviewIn(locale, page, testInfo, '24-editor-nominations');
        expect(await nominationsOf(EDIT_CANDIDATE_EDITOR.grant)).toEqual([EDIT_CANDIDATE_SEEDED_NOMINATION]);
      }
    );
  }
});
