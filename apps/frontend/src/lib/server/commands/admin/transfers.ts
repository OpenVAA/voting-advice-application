import { ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
import { PROJECT_TRANSFER } from '#lib/admin/project/projectTransfer.ts';
import { QUESTION_TRANSFER } from '#lib/admin/questions/import/questionTransfer.ts';
import { STRUCTURE_TRANSFER } from '#lib/admin/structure/structure.ts';
import { TEXT_TRANSFER } from '#lib/admin/texts/textTransfer.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { entityReader } from '#lib/server/admin/entityReader.ts';
import { projectReader } from '#lib/server/admin/projectReader.ts';
import { questionReader } from '#lib/server/admin/questionReader.ts';
import { importTexts, textReader } from '#lib/server/admin/textPages.ts';
import { checkImport, commitImport, exportRows } from '#lib/server/admin/transferPages.ts';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type { ImportCommit } from '#lib/admin/collections/import/importPlan.type.ts';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { TRANSFER_COMMANDS, TransferName } from '#lib/commands/admin/transfers.ts';
import type { StoredReader } from '#lib/server/admin/storedRows.ts';
import type { CommitWriter } from '#lib/server/admin/transferPages.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/** How one transfer is read and written on the server. */
type ServedTransfer = {
  transfer: CollectionTransfer;
  /** Writes a commit with the admin's writer, in one transaction. */
  write: (writer: AdminWriter, commit: ImportCommit) => ReturnType<CommitWriter>;
  /** Makes what reads the stored rows with the admin's writer. @default the rows of the format's collections */
  reader?: (writer: AdminWriter, locales: ReadonlyArray<string>) => StoredReader;
};

const TRANSFERS: Readonly<Record<TransferName, ServedTransfer>> = {
  structure: {
    transfer: STRUCTURE_TRANSFER,
    write: (writer, { items, versions }) => writer.importStructure(items, versions)
  },
  questions: {
    transfer: QUESTION_TRANSFER,
    write: (writer, { items, versions, confirmed }) =>
      writer.importQuestions(items, versions, { confirmed: confirmed.length > 0 }),
    reader: questionReader
  },
  entities: {
    transfer: ENTITY_TRANSFER,
    write: (writer, commit) => writer.importEntities(commit),
    reader: entityReader
  },
  texts: { transfer: TEXT_TRANSFER, write: importTexts, reader: textReader },
  project: {
    transfer: PROJECT_TRANSFER,
    write: (writer, commit) => writer.importProject(commit),
    reader: projectReader
  }
};

/** The Commands that export and import collections, whose replies are those of `transferPages.ts`. */
export const transferCommands = {
  exportRows: ({ writer }, { transfer: name, options }) => {
    const { transfer, reader } = TRANSFERS[name];
    const locales = projectLocales();
    return exportRows(transfer, writer, locales, options, reader?.(writer, locales));
  },
  checkImport: ({ writer }, { transfer: name, ...payload }) => {
    const { transfer, reader } = TRANSFERS[name];
    const locales = projectLocales();
    return checkImport(transfer, writer, payload, locales, reader?.(writer, locales));
  },
  commitImport: ({ writer }, { transfer: name, ...payload }) => {
    const { transfer, write, reader } = TRANSFERS[name];
    const locales = projectLocales();
    return commitImport(
      transfer,
      writer,
      payload,
      locales,
      (commit) => write(writer, commit),
      reader?.(writer, locales)
    );
  }
} satisfies CommandHandlers<typeof TRANSFER_COMMANDS, AdminCommandContext>;
