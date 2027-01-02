import type { PageAction } from '#lib/admin/components/page/index.ts';
import type { TranslationKey } from '#types/index.ts';
import type CollectionTransferDialogs from './components/CollectionTransferDialogs.svelte';

/**
 * Export and Import as secondary actions of an `AdminPage`.
 *
 * @param options.testId - The start of the `data-testid`s.
 * @param options.dialogs - The mounted `CollectionTransferDialogs`, read when one is chosen.
 */
export function transferTools({
  t,
  testId,
  dialogs
}: {
  t: (key: TranslationKey) => string;
  testId: string;
  dialogs: () => CollectionTransferDialogs | undefined;
}): Array<PageAction> {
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
