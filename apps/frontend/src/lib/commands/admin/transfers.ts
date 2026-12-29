import { IMPORT_MAX_ITEMS } from '@openvaa/app-shared';
import { z } from 'zod';
import type { CommandRegistry } from '../command.type';

/** What can be exported and imported, by the `fileSlug` of its `CollectionTransfer`. */
export const TRANSFER_NAMES = ['structure', 'questions', 'entities', 'texts', 'project'] as const;

/** One of {@link TRANSFER_NAMES}. */
export type TransferName = (typeof TRANSFER_NAMES)[number];

/** More than the options any export offers. */
const MAX_EXPORT_OPTIONS = 20;

const TransferSchema = z.enum(TRANSFER_NAMES);

/** The rows a file holds, in the shape of the transfer's own interchange format, whose schema the server checks them with. */
const PatchSchema = z.record(z.string(), z.unknown());

/** The Commands that export and import collections: a list's own, or the whole project's. */
export const TRANSFER_COMMANDS = {
  exportRows: {
    description: 'Read every row of some of the project’s collections as one interchange document.',
    payload: z.strictObject({
      transfer: TransferSchema,
      options: z.array(z.string()).max(MAX_EXPORT_OPTIONS).default([])
    }),
    effect: 'read',
    programUse: { tool: true }
  },
  checkImport: {
    description: 'Compare rows to import with those stored, and change nothing.',
    payload: z.strictObject({ transfer: TransferSchema, patch: PatchSchema }),
    effect: 'read',
    programUse: { tool: true },
    large: true
  },
  commitImport: {
    description: 'Import rows that were checked, in one transaction.',
    payload: z.strictObject({
      transfer: TransferSchema,
      patch: PatchSchema,
      versions: z.array(z.record(z.string(), z.unknown())),
      confirmed: z.array(z.string()).max(IMPORT_MAX_ITEMS),
      removeLinks: z.boolean().optional()
    }),
    effect: 'change',
    programUse: { tool: true },
    large: true
  }
} as const satisfies CommandRegistry;
