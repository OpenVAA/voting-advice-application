import { planQuestionImport } from '#lib/admin/questions/import/planQuestionImport.ts';
import { readImportFile } from '#lib/admin/questions/import/readImportFile.ts';
import type { InterchangeIssue } from '@openvaa/app-shared';
import type { ImportCommitRefusal } from '#lib/admin/questions/import/importMessages.ts';
import type {
  ImportAnswerCounts,
  ImportPlan,
  ImportPlanRow,
  ImportRefusal,
  ImportStoredSnapshot
} from '#lib/admin/questions/import/importPlan.type.ts';
import type { ImportFileRead } from '#lib/admin/questions/import/readImportFile.ts';

/**
 * The import dialog's steps as state, apart from the DOM: the file is read and parsed in the browser, a clean parse is checked by the server and planned over its snapshot, the preview's commit is enabled or disabled with a reason, and the commit is one request whose reply becomes the result, a stale banner or a refusal banner. The module posts through the `postAction` it is given and imports no `$app` module.
 */

/** A form action's reply, as SvelteKit's `deserialize` gives it. */
export type ImportActionReply =
  | { type: 'success' | 'failure'; status: number; data?: Record<string, unknown> }
  | { type: 'redirect'; status: number; location: string }
  | { type: 'error'; status?: number; error: unknown };

/** Post a form action of the questions page, answering `null` when the request itself failed. */
export type ImportPostAction = (action: string, fields: Record<string, string>) => Promise<ImportActionReply | null>;

/** The step the dialog shows. */
export type ImportStep = 'choose' | 'checking' | 'preview' | 'result';

/** A file the first step refuses: a check before the parse failed, or the file could not be read item by item. */
export type ImportFileError = Exclude<ImportFileRead, { type: 'parsed' }>;

/** A file that was read and parsed. */
export type ImportParsedFile = Extract<ImportFileRead, { type: 'parsed' }>;

/** The banner a refused commit shows over the preview. */
export type ImportBanner = { kind: 'stale'; count: number } | { kind: Exclude<ImportCommitRefusal, 'stale'> };

/** The counts of a saved import. */
export type ImportResult = { created: number; updated: number; draftCategories: number; drafts: number };

/** Why the commit is disabled, the first that applies: errors in the file, the server check running, nothing to import, or the acknowledgement not ticked. */
export type ImportCommitReason =
  { kind: 'errors'; count: number } | { kind: 'checking' } | { kind: 'nothing' } | { kind: 'acknowledge' };

/** What a session needs. */
export type ImportSessionOptions = {
  /** Posts a form action of the questions page. */
  postAction: ImportPostAction;
  /** The project's locales, default first. */
  locales: ReadonlyArray<string>;
  /** The project's default locale. */
  defaultLocale: string;
  /** Called once a commit is saved, with its counts. */
  onImported?: (result: ImportResult) => void;
};

/** The collections of an interchange document. */
const COLLECTIONS = ['question_categories', 'questions'] as const;

/** The step state of one import dialog. */
export class ImportSession {
  /** The step the dialog shows. */
  step = $state<ImportStep>('choose');
  /** The refusal of the chosen file, shown as the file field's error. */
  fileError = $state.raw<ImportFileError | null>(null);
  /** The parsed file. */
  read = $state.raw<ImportParsedFile | null>(null);
  /** The stored rows the server check answered. */
  stored = $state.raw<ImportStoredSnapshot | null>(null);
  /** The plan the preview shows. */
  plan = $state.raw<ImportPlan | null>(null);
  /** Whether the server check waits for the file's parse errors to be fixed. */
  serverCheckPending = $state(false);
  /** Whether the last server check failed to run. */
  checkFailed = $state(false);
  /** Whether the admin ticked the acknowledgement of the answered questions' changes. */
  acknowledged = $state(false);
  /** The banner of a refused commit. */
  banner = $state.raw<ImportBanner | null>(null);
  /** Whether a read, a check or a commit is running. */
  pending = $state(false);
  /** The counts of the saved import. */
  result = $state.raw<ImportResult | null>(null);

  /** Why the commit is disabled, or `null` when it is enabled. */
  commitReason = $derived.by((): ImportCommitReason | null => {
    if (this.plan && this.plan.summary.errors > 0) return { kind: 'errors', count: this.plan.summary.errors };
    if (this.step === 'checking') return { kind: 'checking' };
    if (!this.plan?.commit) return { kind: 'nothing' };
    if (this.plan.acknowledgeSet.length > 0 && !this.acknowledged) return { kind: 'acknowledge' };
    return null;
  });

  #options: ImportSessionOptions;
  #file: File | undefined;
  /** Counts the runs, so a reply that answers after a newer run or a reset is dropped. */
  #run = 0;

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
    const read = await readImportFile(file, { locales: this.#options.locales });
    if (run !== this.#run) return;
    if (read.type !== 'parsed') return this.#refuse(read);
    const fileIssues = read.result.issues.filter((issue) => !itemOf(issue));
    if (fileIssues.length) return this.#refuse({ type: 'fileIssues', issues: fileIssues });
    this.read = read;
    if (read.result.issues.length) {
      this.plan = parseErrorPlan(read);
      this.serverCheckPending = true;
      this.pending = false;
      this.step = 'preview';
      return;
    }
    await this.#check(run);
  }

  /** Run the failed server check again on the same parsed file. */
  async checkAgain(): Promise<void> {
    if (!this.read || this.step !== 'checking' || this.pending) return;
    await this.#check(this.#start({ keepFile: true }));
  }

  /**
   * Tick or untick the acknowledgement of the answered questions' changes.
   * @param value - Whether it is ticked.
   */
  setAcknowledged(value: boolean): void {
    this.acknowledged = value;
  }

  /** Commit the previewed plan in one request, unless a reason disables it. */
  async commit(): Promise<void> {
    const plan = this.plan;
    const read = this.read;
    if (this.commitReason || this.pending || !plan?.commit || !read) return;
    const run = this.#run;
    this.pending = true;
    this.banner = null;
    const reply = await this.#options.postAction('commitImport', {
      payload: JSON.stringify({
        patch: read.result.patch,
        versions: plan.commit.versions,
        acknowledged: plan.acknowledgeSet
      })
    });
    if (run !== this.#run) return;
    this.pending = false;
    const result = importedOf(reply);
    if (!result) {
      this.banner = bannerOf(reply);
      return;
    }
    this.result = result;
    this.step = 'result';
    this.#options.onImported?.(result);
  }

  /** Read and check the same file again, rebuilding the preview. */
  async recheck(): Promise<void> {
    if (this.pending) return;
    await this.choose(this.#file);
  }

  /** Return to the first step with no file chosen. */
  chooseAnother(): void {
    this.reset();
  }

  /** Forget the file and every result, back on the first step; a reply still on its way is dropped. */
  reset(): void {
    this.#start();
    this.#file = undefined;
    this.step = 'choose';
  }

  /** Start a run: forget the previous one's results and return its number. */
  #start({ keepFile = false }: { keepFile?: boolean } = {}): number {
    this.#run += 1;
    if (!keepFile) {
      this.read = null;
      this.fileError = null;
    }
    this.stored = null;
    this.plan = null;
    this.serverCheckPending = false;
    this.checkFailed = false;
    this.acknowledged = false;
    this.banner = null;
    this.result = null;
    this.pending = false;
    return this.#run;
  }

  #refuse(error: ImportFileError): void {
    this.fileError = error;
    this.pending = false;
    this.step = 'choose';
  }

  /** Post the server check of the parsed file and plan over its reply. */
  async #check(run: number): Promise<void> {
    const read = this.read;
    if (!read) return;
    this.step = 'checking';
    this.checkFailed = false;
    this.pending = true;
    const reply = await this.#options.postAction('checkImport', {
      payload: JSON.stringify({ patch: read.result.patch })
    });
    if (run !== this.#run) return;
    this.pending = false;
    const checked = checkedOf(reply);
    if (!checked) {
      this.checkFailed = true;
      return;
    }
    this.stored = checked.stored;
    this.plan = planQuestionImport({
      patch: read.result.patch,
      stored: checked.stored,
      counts: checked.counts,
      answersFit: checked.answersFit,
      refusals: checked.refusals,
      locales: this.#options.locales,
      defaultLocale: this.#options.defaultLocale
    });
    this.acknowledged = false;
    this.step = 'preview';
  }
}

/**
 * Create the step state of one import dialog.
 * @param options - The action poster, the project's locales and the callback of a saved import.
 * @returns The session.
 */
export function createImportSession(options: ImportSessionOptions): ImportSession {
  return new ImportSession(options);
}

/** The data of a `checkImport` reply. */
type CheckedData = {
  stored: ImportStoredSnapshot;
  counts: Record<string, ImportAnswerCounts>;
  answersFit: Record<string, boolean>;
  refusals: Record<string, ImportRefusal>;
};

/** The data of a successful check, or `null` for any other reply. */
function checkedOf(reply: ImportActionReply | null): CheckedData | null {
  if (reply?.type !== 'success' || reply.data?.type !== 'checked') return null;
  const { stored, counts, answersFit, refusals } = reply.data as Partial<CheckedData>;
  if (!stored) return null;
  return { stored, counts: counts ?? {}, answersFit: answersFit ?? {}, refusals: refusals ?? {} };
}

/** The counts of a saved commit, or `null` for any other reply. */
function importedOf(reply: ImportActionReply | null): ImportResult | null {
  if (reply?.type !== 'success' || reply.data?.type !== 'imported') return null;
  const data = reply.data;
  return {
    created: Number(data.created) || 0,
    updated: Number(data.updated) || 0,
    draftCategories: Number(data.draftCategories) || 0,
    drafts: Number(data.drafts) || 0
  };
}

/**
 * The banner of a refused commit, chosen by the reply's type and status alone. A plan the server finds errors in or nothing to commit for means the stored rows moved, worded as the database's refusal and as stale.
 */
function bannerOf(reply: ImportActionReply | null): ImportBanner {
  if (reply?.type !== 'failure') return { kind: 'failed' };
  if (reply.status === 403) return { kind: 'forbidden' };
  switch (reply.data?.type) {
    case 'stale':
      return { kind: 'stale', count: Number(reply.data.count) || 0 };
    case 'nothing':
      return { kind: 'stale', count: 0 };
    case 'refusedAnswers':
      return { kind: 'refusedAnswers' };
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
  issue: InterchangeIssue
): { collection?: (typeof COLLECTIONS)[number]; position?: number; row?: number } | null {
  const [collection, position] = issue.path;
  if ((COLLECTIONS as ReadonlyArray<unknown>).includes(collection) && typeof position === 'number')
    return { collection: collection as (typeof COLLECTIONS)[number], position, row: issue.row };
  if (issue.row !== undefined) return { row: issue.row };
  return null;
}

/**
 * The plan of a file whose parse refused some items: one error row per refused item, in file order, with its issues; the file's notices; no commit. The rows the parse accepted are planned only once the server check runs.
 */
function parseErrorPlan(read: ImportParsedFile): ImportPlan {
  const rows = new Map<string, ImportPlanRow & { order: [number, number] }>();
  for (const issue of read.result.issues) {
    const item = itemOf(issue);
    if (!item) continue;
    const key = item.row !== undefined ? `row:${item.row}` : `${item.collection}:${item.position}`;
    let row = rows.get(key);
    if (!row) {
      const externalId = issue.params?.external_id;
      row = {
        kind: item.collection === 'question_categories' ? 'category' : 'question',
        externalId: typeof externalId === 'string' ? externalId : '',
        source: { row: item.row, position: item.position ?? 0, columns: {}, empty: [] },
        outcome: 'error',
        changes: [],
        issues: [],
        notices: [],
        names: {},
        order: [item.row ?? COLLECTIONS.indexOf(item.collection!), item.position ?? 0]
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
    summary: {
      create: 0,
      update: 0,
      acknowledge: 0,
      unchanged: 0,
      errors: ordered.length,
      draftCategories: 0,
      notices: fileNotices.length
    },
    acknowledgeSet: [],
    commit: null
  };
}
