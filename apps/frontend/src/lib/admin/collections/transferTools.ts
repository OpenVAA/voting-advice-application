import type { PageTool } from '#lib/admin/components/page/index.ts';
import type { TranslationKey } from '#types/index.ts';

/** What opens the dialogs of an export and an import, as `CollectionTransferActions` does. */
type TransferDialogs = { openImport: () => void; openExport: () => void };

/**
 * Export and Import as tools of an `AdminPage`.
 *
 * @param options.testId - The start of the `data-testid`s.
 * @param options.dialogs - The mounted `CollectionTransferActions`, read when a tool is chosen.
 */
export function transferTools({
  t,
  testId,
  dialogs
}: {
  t: (key: TranslationKey) => string;
  testId: string;
  dialogs: () => TransferDialogs | undefined;
}): Array<PageTool> {
  return [
    {
      label: t('adminApp.collections.list.export'),
      icon: 'download',
      onSelect: () => dialogs()?.openExport(),
      testId: `${testId}-export`
    },
    {
      label: t('adminApp.collections.list.import'),
      icon: 'upload',
      onSelect: () => dialogs()?.openImport(),
      testId: `${testId}-import`
    }
  ];
}
