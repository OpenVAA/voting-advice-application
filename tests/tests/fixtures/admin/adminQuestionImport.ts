/**
 * @file The page objects of the Admin App's import and export dialogs.
 *
 * The question specs consume them through the `adminQuestionImport` and `adminQuestionExport` fixtures of `adminQuestions.fixture.ts`.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`. Every step waits for what it caused and throws when it does not come.
 */

import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { pressPageAction } from './adminKit.fixture';
import { TIMEOUTS } from '../../helpers';
import { EXPORT_TEST_IDS, IMPORT_TEST_IDS } from '../../utils/adminQuestionsData';
import { messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';
import type { ImportSectionKind } from '../../utils/adminQuestionsData';

/** The catalogue file of the import and export dialogs. */
const MESSAGES = 'adminApp.import';

/** The test ids of a dialog and of the button that opens it, which differ from page to page; those inside the dialog do not. */
export interface DialogTestIds {
  readonly open: string;
  readonly dialog: string;
}

/** A file the export downloaded: its name and its bytes. */
export interface DownloadedFile {
  readonly fileName: string;
  readonly bytes: Buffer;
}

/** A file format the export writes. */
export type ExportFormat = 'xlsx' | 'csv' | 'json';

/** A file to put in the import's file field. */
export interface ImportFile {
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: Buffer;
}

/**
 * The page object of an export dialog: the question list's, or that of another page that offers an export.
 *
 * @param page - The page that offers the export, signed in as an admin.
 * @param ids - The test ids of the button that opens the dialog and of the dialog. Default: the question list's.
 */
export function createAdminExportDialog(page: Page, ids: DialogTestIds = EXPORT_TEST_IDS) {
  const dialog = page.getByTestId(ids.dialog);

  function formatRadio(format: ExportFormat): Locator {
    return dialog
      .getByTestId(EXPORT_TEST_IDS.format)
      .getByRole('radio', { name: messageOf(MESSAGES, `export.format.${format}`), exact: true });
  }

  return {
    /** The dialog. */
    dialog(): Locator {
      return dialog;
    },

    /** Press the button that opens the export and wait for the dialog with its Download button. */
    async open(): Promise<void> {
      await pressPageAction(page, ids.open);
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(dialog.getByTestId(EXPORT_TEST_IDS.download)).toBeEnabled({ timeout: TIMEOUTS.page });
    },

    /** Choose a file format and wait until it is checked; the Columns select shows for XLSX and CSV only. */
    async chooseFormat(format: ExportFormat): Promise<void> {
      const radio = formatRadio(format);
      await radio.check();
      await expect(radio).toBeChecked();
      await expect(dialog.getByTestId(EXPORT_TEST_IDS.expansion)).toHaveCount(format === 'json' ? 0 : 1);
    },

    /** Assert the format the dialog opens with, and that the Columns select shows for it. */
    async expectDefaultFormat(format: ExportFormat): Promise<void> {
      await expect(formatRadio(format)).toBeChecked();
      await expect(dialog.getByTestId(EXPORT_TEST_IDS.expansion)).toHaveCount(format === 'json' ? 0 : 1);
    },

    /** Choose the Columns setting of an XLSX or CSV export and wait until it is selected. */
    async chooseExpansion(expansion: 'default' | 'all' | 'none'): Promise<void> {
      const select = dialog.getByTestId(EXPORT_TEST_IDS.expansion);
      await select.selectOption({ value: expansion });
      await expect(select).toHaveValue(expansion);
    },

    /** The notice of the images the export leaves out. */
    imagesNotice(): Locator {
      return dialog.getByTestId(EXPORT_TEST_IDS.imagesOmitted);
    },

    /** The notice of the languages the export leaves out because the project does not serve them. */
    unservedNotice(): Locator {
      return dialog.getByTestId(EXPORT_TEST_IDS.unservedLocales);
    },

    /** Press Download, wait for the file and for the dialog to close, and answer the file. */
    async download(): Promise<DownloadedFile> {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: TIMEOUTS.page }),
        dialog.getByTestId(EXPORT_TEST_IDS.download).click()
      ]);
      const path = await download.path();
      await expect(dialog).toBeHidden({ timeout: TIMEOUTS.page });
      return { fileName: download.suggestedFilename(), bytes: await readFile(path) };
    }
  };
}

export type AdminExportDialogFixture = ReturnType<typeof createAdminExportDialog>;

/**
 * The page object of an import dialog: the question list's, or that of another page that offers an import.
 *
 * @param page - The page that offers the import, signed in as an admin.
 * @param ids - The test ids of the button that opens the dialog and of the dialog. Default: the question list's.
 */
export function createAdminImportDialog(page: Page, ids: DialogTestIds = IMPORT_TEST_IDS) {
  const dialog = page.getByTestId(ids.dialog);
  const preview = dialog.getByTestId(IMPORT_TEST_IDS.preview);
  const commitButton = dialog.getByTestId(IMPORT_TEST_IDS.commit);

  return {
    /** The dialog. */
    dialog(): Locator {
      return dialog;
    },

    /** Press the button that opens the import and wait for the dialog with its file field. */
    async open(): Promise<void> {
      await pressPageAction(page, ids.open);
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.file)).toBeVisible();
    },

    /** Put a file in the file field. */
    async choose(file: ImportFile): Promise<void> {
      await dialog.getByTestId(IMPORT_TEST_IDS.file).setInputFiles(file);
    },

    /** Press Check file and wait until the preview is shown or the file field shows its error. */
    async check(): Promise<void> {
      await dialog.getByTestId(IMPORT_TEST_IDS.check).click();
      const file = dialog.getByTestId(IMPORT_TEST_IDS.file);
      await expect
        .poll(
          async () =>
            (await preview.isVisible()) ||
            (await file.evaluateAll((inputs) => inputs.some((input) => input.getAttribute('aria-invalid') === 'true'))),
          { timeout: TIMEOUTS.slowPage }
        )
        .toBe(true);
    },

    /** The preview's scroll region. */
    preview(): Locator {
      return preview;
    },

    /** The section of the preview listing rows of a kind. */
    section(kind: ImportSectionKind): Locator {
      return dialog.getByTestId(`${IMPORT_TEST_IDS.section}${kind}`);
    },

    /** The rows of a section; with no section named, the rows of all of them. */
    rows(kind?: ImportSectionKind): Locator {
      const listed = kind ? dialog.getByTestId(`${IMPORT_TEST_IDS.section}${kind}`) : dialog;
      return listed.getByTestId(IMPORT_TEST_IDS.row);
    },

    /** The line a file that changes nothing shows. */
    noChanges(): Locator {
      return dialog.getByTestId(IMPORT_TEST_IDS.noChanges);
    },

    /** The preview row of an external id, matched exactly on the row's `data-external-id`: a question row also names its category's external id in its text. */
    rowFor(externalId: string): Locator {
      // reason: a row is told apart by its `data-external-id`, the external id the markup declares beside the shared test id; it reads no translated string.
      // eslint-disable-next-line playwright/no-restricted-locators
      return preview.locator(`[data-testid="${IMPORT_TEST_IDS.row}"][data-external-id="${externalId}"]`);
    },

    /** Tick the confirmation and wait until it is checked. */
    async confirm(): Promise<void> {
      const box = dialog.getByTestId(IMPORT_TEST_IDS.confirm);
      await box.check();
      await expect(box).toBeChecked();
    },

    /** Untick the confirmation and wait until it is unchecked. */
    async unconfirm(): Promise<void> {
      const box = dialog.getByTestId(IMPORT_TEST_IDS.confirm);
      await box.uncheck();
      await expect(box).not.toBeChecked();
    },

    /** The summary's sentence on the stored rows the file does not name. */
    absentLine(): Locator {
      return dialog.getByTestId(IMPORT_TEST_IDS.absent);
    },

    /** The warning that the rows changed after the check, shown when a commit is refused as stale. */
    staleBanner(): Locator {
      return dialog.getByTestId(IMPORT_TEST_IDS.stale);
    },

    /** Press Import changes and wait for the stale warning, the preview staying open. */
    async commitExpectingStale(): Promise<void> {
      await expect(commitButton).toBeEnabled();
      await commitButton.click();
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.stale)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.result)).toHaveCount(0);
    },

    /** Import changes. */
    commitButton(): Locator {
      return commitButton;
    },

    /** Press Import changes and wait for the result step. */
    async commit(): Promise<void> {
      await expect(commitButton).toBeEnabled();
      await commitButton.click();
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.result)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Press Check the file again and wait for the preview it rebuilds. */
    async recheck(): Promise<void> {
      await dialog.getByTestId(IMPORT_TEST_IDS.recheck).click();
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.stale)).toBeHidden({ timeout: TIMEOUTS.slowPage });
      await expect(preview).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Press Close on the result step and wait for the dialog to close. */
    async close(): Promise<void> {
      await dialog.getByTestId(IMPORT_TEST_IDS.close).click();
      await expect(dialog).toBeHidden({ timeout: TIMEOUTS.page });
    },

    /** Press Cancel before the commit and wait for the dialog to close. */
    async cancel(): Promise<void> {
      await dialog.getByTestId(IMPORT_TEST_IDS.cancel).click();
      await expect(dialog).toBeHidden({ timeout: TIMEOUTS.page });
    },

    /** The text of the reason Import changes is disabled, after asserting it is disabled and described by that reason. */
    async commitReason(): Promise<string> {
      await expect(commitButton).toBeDisabled();
      const reasonId = (await commitButton.getAttribute('aria-describedby'))?.split(' ')[0];
      if (!reasonId) throw new Error('adminQuestionImport: Import changes is disabled without a reason');
      const reason = await page.evaluate((id) => document.getElementById(id)?.textContent ?? null, reasonId);
      if (reason === null) throw new Error(`adminQuestionImport: no element ${reasonId} gives the reason`);
      return reason.trim();
    }
  };
}

export type AdminImportDialogFixture = ReturnType<typeof createAdminImportDialog>;
