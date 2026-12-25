import type { TransferDescription } from '../importDescription.type';
import type { ImportedCode, ImportPlan } from '../importPlan.type';

export type ImportCodesProps = {
  /**
   * The import, whose `codes` texts word the warning, the button and the file.
   */
  description: TransferDescription;
  /**
   * The registration codes the import made.
   */
  codes: ReadonlyArray<ImportedCode>;
  /**
   * The plan that was imported, whose rows name whom the codes are for.
   */
  plan: ImportPlan;
  /**
   * The project's name, which starts the file's name, or null when it is unknown.
   */
  projectName: string | null;
};
