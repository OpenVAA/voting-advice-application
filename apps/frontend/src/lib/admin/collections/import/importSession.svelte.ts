import { collectionsOf, entriesOf } from '@openvaa/app-shared';
import { readImportFile } from './readImportFile';
import type { InterchangeIssue } from '@openvaa/app-shared';
import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { TRANSFER_COMMANDS } from '#lib/commands/admin/transfers.ts';
import type { CommandPayload } from '#lib/commands/index.ts';
import type { TransferDescription } from './importDescription.type';
import type { ImportedCode, ImportPlan, ImportPlanRow, RefusedRow } from './importPlan.type';
import type { ImportFileRead } from './readImportFile';

/**
 * The import dialog's steps as state, apart from the DOM: the file is read and parsed in the browser, a clean parse is checked by the server and planned over its snapshot, the preview's commit is enabled or disabled with a reason, and the commit is one request whose reply becomes the result, a stale banner or a refusal banner. The module calls the Commands it is given and imports no `$app` module.
 */

/** The Commands an import calls. */
export type ImportCommands = Pick<AdminCommands, 'checkImport' | 'commitImport'>;

type CheckResult = Awaited<ReturnType<ImportCommands['checkImport']>>;
type CommitResult = Awaited<ReturnType<ImportCommands['commitImport']>>;

/** The step the dialog shows. */
export type ImportStep = 'choose' | 'checking' | 'preview' | 'result';

/** A file the first step refuses: a check before the parse failed, or the file could not be read item by item. */
export type ImportFileError = Exclude<ImportFileRead, { type: 'parsed' }>;

/** A file that was read and parsed. */
export type ImportParsedFile = Extract<ImportFileRead, { type: 'parsed' }>;

/** The banner a refused commit shows over the preview. */
export type ImportBanner = { kind: string; count?: number };

/** The counts of a saved import: the rows created and updated, and the counts the description's result adds. */
export type ImportResult = { created: number; updated: number } & Record<string, number>;

/** Why the server check did not answer a snapshot: the request failed, the admin may not import, or stored rows the format cannot carry. */
export type ImportCheckRefusal =
  { kind: 'failed' } | { kind: 'forbidden' } | { kind: 'refusedRows'; items: Array<Pick<RefusedRow, 'kind' | 'code'>> };

/** Why the commit is disabled, the first that applies: errors in the file, the server check running, nothing to import, or the confirmation not ticked. */
export type ImportCommitReason =
  { kind: 'errors'; count: number } | { kind: 'checking' } | { kind: 'nothing' } | { kind: 'confirm' };

/** What a session needs. */
export type ImportSessionOptions = {
  /** The import. */
  description: TransferDescription;
  /** The Admin App's Commands. */
  commands: ImportCommands;
  /** The project's locales, default first. */
  locales: ReadonlyArray<string>;
  /** The project's default locale. */
  defaultLocale: string;
  /** Called once a commit is saved, with its counts. */
  onImported?: (result: ImportResult) => void;
};

/** The largest payload a session sends: the server's `BODY_SIZE_LIMIT` of 16 MiB, less room for what surrounds the rows. */
export const MAX_PAYLOAD_BYTES = 16 * 1024 * 1024 - 64 * 1024;

const TOO_LARGE_TO_SEND: ImportFileError = { type: 'refused', key: 'adminApp.import.file.tooLargeToSend' };

/** The step state of one import dialog. */
export class ImportSession {
  /** The step the dialog shows. */
  step = $state<ImportStep>('choose');
  /** The refusal of the chosen file, shown as the file field's error. */
  fileError = $state.raw<ImportFileError | null>(null);
  /** The parsed file. */
  read = $state.raw<ImportParsedFile | null>(null);
  /** The data the server check answered. */
  checked = $state.raw<object | null>(null);
  /** The plan the preview shows. */
  plan = $state.raw<ImportPlan | null>(null);
  /** Whether the server check waits for the file's parse errors to be fixed. */
  serverCheckPending = $state(false);
  /** Why the last server check answered no snapshot, or `null`. */
  checkRefusal = $state.raw<ImportCheckRefusal | null>(null);
  /** Whether the admin ticked the confirmation of the changes that need one. */
  confirmed = $state(false);
  /** Whether the admin chose to remove the links the file leaves out. */
  removeLinks = $state(false);
  /** The banner of a refused commit. */
  banner = $state.raw<ImportBanner | null>(null);
  /** Whether a read, a check or a commit is running. */
  pending = $state(false);
  /** The counts of the saved import. */
  result = $state.raw<ImportResult | null>(null);
  /** The registration codes the saved import made, which are kept nowhere else. */
  codes = $state.raw<ReadonlyArray<ImportedCode>>([]);
  /** The project's name, once an import that made codes is saved. */
  projectName = $state.raw<string | null>(null);

  /** Why the commit is disabled, or `null` when it is enabled. */
  commitReason = $derived.by((): ImportCommitReason | null => {
    if (this.plan && this.plan.summary.errors > 0) return { kind: 'errors', count: this.plan.summary.errors };
    if (this.step === 'checking') return { kind: 'checking' };
    if (!this.plan?.commit) return { kind: 'nothing' };
    if (this.plan.confirmSet.length > 0 && !this.confirmed) return { kind: 'confirm' };
    return null;
  });

  #options: ImportSessionOptions;
  #file: File | undefined;
  /** Counts the runs, so a reply that answers after a newer run or a reset is dropped. */
  #run = 0;

  /** The names of the format's collections. */
  get #names(): ReadonlyArray<string> {
    return Object.keys(this.#options.description.format.collections);
  }

  constructor(options: ImportSessionOptions) {
    this.#options = options;
  }

  /**
   * Read a chosen file: a refused file stays on the first step with its error; a file with parse errors is previewed at once with the server check pending; a clean file is checked by the server and previewed with the plan over its snapshot.
   * @param file - The chosen file, or `undefined` when none is chosen.
   */
  async choose(file: File | undefined): Promise<void> {
    const run = this.#start();
    this.#file = file;
    this.pending = true;
    const read = await readImportFile(file, {
      format: this.#options.description.format,
      locales: this.#options.locales,
      isWorkbook: !!this.#options.description.workbook,
      limits: this.#options.description.limits
    });
    if (run !== this.#run) return;
    if (read.type !== 'parsed') return this.#refuse(read);
    const fileIssues = read.result.issues.filter((issue) => !itemOf(issue, this.#names));
    if (fileIssues.length) return this.#refuse({ type: 'fileIssues', issues: fileIssues });
    this.read = read;
    if (read.result.issues.length) {
      this.plan = parseErrorPlan(read, this.#options.description);
      this.serverCheckPending = true;
      this.pending = false;
      this.step = 'preview';
      return;
    }
    await this.#check(run);
  }

  /**
   * Tick or untick the confirmation of the changes.
   * @param value - Whether it is ticked.
   */
  setConfirmed(value: boolean): void {
    this.confirmed = value;
  }

  /**
   * Choose whether the links the file leaves out are removed, and plan the import again.
   * @param value - Whether they are removed.
   */
  setRemoveLinks(value: boolean): void {
    if (this.pending) return;
    this.removeLinks = value;
    this.#plan();
  }

  /** Commit the previewed plan in one request, unless a reason disables it. */
  async commit(): Promise<void> {
    const plan = this.plan;
    const read = this.read;
    if (this.commitReason || this.pending || !plan?.commit || !read) return;
    const payload = {
      ...this.#payloadOf(read),
      versions: [...plan.commit.versions],
      confirmed: [...plan.confirmSet],
      ...(this.removeLinks ? { removeLinks: true } : {})
    };
    if (isTooLarge(payload)) return this.#refuse(TOO_LARGE_TO_SEND);
    const run = this.#run;
    this.pending = true;
    this.banner = null;
    const reply = await this.#options.commands.commitImport(payload);
    if (run !== this.#run) return;
    this.pending = false;
    const result = importedOf(reply, plan, this.#options.description);
    if (!result) {
      this.banner = bannerOf(reply, this.#options.description);
      return;
    }
    this.result = result;
    this.codes = codesOf(reply);
    this.projectName = projectNameOf(reply);
    this.step = 'result';
    this.#options.onImported?.(result);
  }

  /** Read and check the same file again, rebuilding the preview. */
  async recheck(): Promise<void> {
    if (this.pending) return;
    await this.choose(this.#file);
  }

  /** Forget the file and every result, back on the first step; a reply still on its way is dropped. */
  reset(): void {
    this.#start();
    this.#file = undefined;
    this.step = 'choose';
  }

  /** Start a run: forget the previous one's results and return its number. */
  #start(): number {
    this.#run += 1;
    this.read = null;
    this.fileError = null;
    this.checked = null;
    this.plan = null;
    this.serverCheckPending = false;
    this.checkRefusal = null;
    this.confirmed = false;
    this.removeLinks = false;
    this.banner = null;
    this.result = null;
    this.codes = [];
    this.pending = false;
    return this.#run;
  }

  #refuse(error: ImportFileError): void {
    this.fileError = error;
    this.pending = false;
    this.step = 'choose';
  }

  /**
   * The transfer and the rows that a check or a commit sends. The columns and the empty cells of each row stay in the browser: they place and word the notices that its own plan shows, and in a wide table they are most of the size.
   */
  #payloadOf(read: ImportParsedFile): CommandPayload<(typeof TRANSFER_COMMANDS)['checkImport']> {
    const { patch } = read.result;
    const rows = Object.fromEntries(
      this.#names.map((name) => [
        name,
        entriesOf(patch, name).map((entry) => ({ ...entry, source: { ...entry.source, columns: {}, empty: [] } }))
      ])
    );
    return { transfer: this.#options.description.fileSlug, patch: { ...patch, ...rows } };
  }

  /** Have the server check the parsed file and plan over its reply. */
  async #check(run: number): Promise<void> {
    const read = this.read;
    if (!read) return;
    const payload = this.#payloadOf(read);
    if (isTooLarge(payload)) return this.#refuse(TOO_LARGE_TO_SEND);
    this.step = 'checking';
    this.checkRefusal = null;
    this.pending = true;
    const reply = await this.#options.commands.checkImport(payload);
    if (run !== this.#run) return;
    this.pending = false;
    const checked = checkedOf(reply);
    if (!checked) {
      this.checkRefusal = checkRefusalOf(reply);
      return;
    }
    this.checked = checked;
    this.#plan();
    this.step = 'preview';
  }

  /** Plan the parsed file over the checked rows. */
  #plan(): void {
    if (!this.read || !this.checked) return;
    this.plan = this.#options.description.plan({
      patch: this.read.result.patch,
      checked: this.checked,
      locales: this.#options.locales,
      defaultLocale: this.#options.defaultLocale,
      removeLinks: this.removeLinks
    });
    this.confirmed = false;
  }
}

/**
 * Create the step state of one import dialog.
 * @param options - The Commands, the project's locales and the callback of a saved import.
 * @returns The session.
 */
export function createImportSession(options: ImportSessionOptions): ImportSession {
  return new ImportSession(options);
}

/** Whether a payload is larger than the server takes. */
function isTooLarge(payload: object): boolean {
  return new Blob([JSON.stringify(payload)]).size > MAX_PAYLOAD_BYTES;
}

/** The data of a successful check, or `null` for any other reply. */
function checkedOf(reply: CheckResult): object | null {
  if (reply.type !== 'success') return null;
  const { type: _type, ...checked } = reply.data;
  return checked;
}

/** Why a check answered no snapshot, chosen by the reply's type and status alone. */
function checkRefusalOf(reply: CheckResult): ImportCheckRefusal {
  if (reply.type !== 'failure') return { kind: 'failed' };
  if (reply.status === 403) return { kind: 'forbidden' };
  if (reply.data.type === 'refusedRows') return { kind: 'refusedRows', items: reply.data.items };
  return { kind: 'failed' };
}

/** The counts of a saved commit, or `null` for any other reply. A count that the reply does not have is the one of the plan it saved. */
function importedOf(reply: CommitResult, { summary }: ImportPlan, { texts }: TransferDescription): ImportResult | null {
  if (reply.type !== 'success') return null;
  const { created, updated } = reply.data;
  const counts: Readonly<Record<string, unknown>> = reply.data;
  const planned: Readonly<Record<string, number>> = summary;
  const added = Object.keys(texts.result ?? {}).map((key) => [key, counts[key] ?? planned[key]]);
  return { created, updated, ...Object.fromEntries(added) };
}

/** The registration codes a saved commit answered. */
function codesOf(reply: CommitResult): ReadonlyArray<ImportedCode> {
  return (reply.type === 'success' && reply.data.codes) || [];
}

/** The project's name, where a saved commit answered it. */
function projectNameOf(reply: CommitResult): string | null {
  return (reply.type === 'success' && 'projectName' in reply.data && reply.data.projectName) || null;
}

/**
 * The banner of a refused commit, chosen by the reply's type and status alone. A plan the server finds errors in or nothing to commit for means the stored rows moved, worded as the database's refusal and as stale.
 */
function bannerOf(reply: CommitResult, { texts }: TransferDescription): ImportBanner {
  if (reply.type !== 'failure') return { kind: 'failed' };
  if (reply.status === 403) return { kind: 'forbidden' };
  const { data } = reply;
  if (Object.hasOwn(texts.refusals ?? {}, data.type)) return { kind: data.type };
  switch (data.type) {
    case 'stale':
      return { kind: 'stale', count: data.count };
    case 'nothing':
      return { kind: 'stale', count: 0 };
    case 'refusedInvalid':
    case 'invalid':
    case 'refusedRows':
      return { kind: 'refusedInvalid' };
    default:
      return { kind: 'failed' };
  }
}

/** The item of the file an issue concerns: its collection and position, or its table row; `null` for an issue of the file as a whole. */
function itemOf(
  issue: InterchangeIssue,
  names: ReadonlyArray<string>
): { collection?: string; position?: number; row?: number } | null {
  const [collection, position] = issue.path;
  if (typeof collection === 'string' && names.includes(collection) && typeof position === 'number')
    return { collection, position, row: issue.row };
  if (issue.row !== undefined) return { row: issue.row };
  return null;
}

/**
 * The plan of a file whose parse refused some items: one error row per refused item, in file order, with its issues; the file's notices; no commit. The rows the parse accepted are planned only once the server check runs.
 */
function parseErrorPlan(read: ImportParsedFile, { format, texts }: TransferDescription): ImportPlan {
  const collections = new Map(collectionsOf(format));
  const names = [...collections.keys()];
  const defaultKind = collections.get(names.at(-1)!)!.kind;
  const rows = new Map<string, ImportPlanRow & { order: [number, number] }>();
  for (const issue of read.result.issues) {
    const item = itemOf(issue, names);
    if (!item) continue;
    const key = item.row !== undefined ? `row:${item.row}` : `${item.collection}:${item.position}`;
    let row = rows.get(key);
    if (!row) {
      const externalId = issue.params?.external_id;
      const place = item.row === undefined ? undefined : read.places?.[item.row - 1];
      const collection = item.collection ?? place?.collection;
      row = {
        kind: (collection && collections.get(collection)?.kind) ?? defaultKind,
        externalId: typeof externalId === 'string' ? externalId : '',
        source: {
          row: item.row,
          place: place && { sheet: place.sheet, row: place.row },
          position: item.position ?? 0,
          columns: {},
          empty: []
        },
        outcome: 'error',
        changes: [],
        issues: [],
        notices: [],
        names: {},
        order: [item.row ?? names.indexOf(item.collection!), item.position ?? 0]
      };
      rows.set(key, row);
    }
    row.issues.push(issue);
  }
  const ordered = [...rows.values()]
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1])
    .map(({ order: _order, ...row }) => row);
  const fileNotices = read.result.patch.notices
    .filter(({ row }) => row === undefined)
    .map(({ code, params, column }) => ({ code, params: { ...params }, ...(column === undefined ? {} : { column }) }));
  return {
    rows: ordered,
    fileNotices,
    absentCount: 0,
    leftOutLinks: 0,
    summary: {
      create: 0,
      update: 0,
      confirm: 0,
      unchanged: 0,
      errors: ordered.length,
      notices: fileNotices.length,
      ...Object.fromEntries(Object.keys(texts.summary ?? {}).map((key) => [key, 0]))
    },
    confirmSet: [],
    commit: null
  };
}
