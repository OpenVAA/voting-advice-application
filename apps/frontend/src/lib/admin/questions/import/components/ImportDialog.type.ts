import type { ImportDialogProps as CollectionImportDialogProps } from '#lib/admin/collections/import/components/index.ts';

export type ImportDialogProps = Omit<CollectionImportDialogProps, 'description'>;
