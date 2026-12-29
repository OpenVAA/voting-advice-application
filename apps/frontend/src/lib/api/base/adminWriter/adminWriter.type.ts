import type { AccountAdminWriter } from './accounts.type';
import type { BrandingAdminWriter } from './branding.type';
import type { CollectionAdminWriter } from './collections.type';
import type { ContestantAdminWriter } from './contestants.type';
import type { ImportAdminWriter } from './imports.type';
import type { JobAdminWriter } from './jobs.type';
import type { MailingAdminWriter } from './mailings.type';
import type { NominationAdminWriter } from './nominations.type';
import type { OfficialListAdminWriter } from './officialList.type';
import type { LatestPreview } from './previews.type';
import type { ProjectAdminWriter } from './project.type';
import type { QuestionAdminWriter } from './questions.type';
import type { SettingsAdminWriter } from './settings.type';

/**
 * Everything the Admin App reads and writes, on one project and as one user, whatever stores the data.
 *
 * The Commands of the Admin App read and write through it alone, except a long-running job, which builds a writer of its own. Most of its writes are a Command under the same name; a Command that composes several, or gives a reduced form of one, has a name of its own.
 *
 * An implementation asks nobody else what the caller may do: access and the rules of the content are enforced where the data is stored, whichever way a write reaches it, and a refusal is one of the outcomes a method names.
 */
export interface AdminWriter
  extends
    AccountAdminWriter,
    ProjectAdminWriter,
    CollectionAdminWriter,
    ContestantAdminWriter,
    NominationAdminWriter,
    QuestionAdminWriter,
    ImportAdminWriter,
    SettingsAdminWriter,
    BrandingAdminWriter,
    MailingAdminWriter,
    JobAdminWriter,
    OfficialListAdminWriter {}

/** An admin writer for a connected program that previews what the program may change and changes nothing. Every write answers what the write itself would. */
export interface PreviewingAdminWriter extends AdminWriter {
  /** What became of the latest change it was asked for, or `undefined` when there was none or it was refused as the write itself would be. */
  readonly latestPreview: LatestPreview | undefined;
}
