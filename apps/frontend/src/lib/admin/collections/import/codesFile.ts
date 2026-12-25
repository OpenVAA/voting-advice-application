import { downloadBlob, exportFileName } from './writeExportFile';
import { writeXlsxBlob } from './xlsx';
import type { TranslationKey } from '#types/index.ts';

/**
 * Download registration codes as one spreadsheet, with the name and the external id of whom each is for.
 * @param t - The translation function.
 * @param projectName - The project's name, or null when it is unknown.
 * @param rows - The codes.
 * @returns Whether the file was made.
 */
export async function downloadCodesFile(
  t: (key: TranslationKey) => string,
  projectName: string | null,
  rows: Array<[name: string, externalId: string, code: string]>
): Promise<boolean> {
  const header = [
    t('adminApp.contestants.columns.name'),
    t('adminApp.contestants.columns.externalId'),
    t('adminApp.contestants.invitation.kinds.code')
  ];
  try {
    downloadBlob(
      await writeXlsxBlob(header, rows),
      exportFileName(projectName, 'registration-codes', 'xlsx', new Date())
    );
    return true;
  } catch {
    return false;
  }
}
