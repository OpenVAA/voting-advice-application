import { bulkImportItems, collectionsOf, entriesOf, isClearToken, issuesFromZod } from '@openvaa/app-shared';
import { changeShape, fieldChanges, fieldOfRef, isUnchanged } from './fieldChanges';
import { mergeItem } from './mergeItem';
import { addCellNotices, locateIssue } from './planRows';
import type {
  AnyImportPatch,
  AnyInterchangeItem,
  ImportEntry,
  InterchangeCollection,
  InterchangeFormat,
  InterchangeIssue,
  LocalizedString
} from '@openvaa/app-shared';
import type {
  ImportCommit,
  ImportCommitItem,
  ImportNotice,
  ImportPlan,
  ImportPlanRow,
  ImportRowVersion,
  ImportStoredRows
} from './importPlan.type';
import type { ImportItem } from './importValues';
import type { ItemIssue, PlanningRow } from './planRows';

/**
 * The planner of an import: from a patch and a snapshot of the stored rows, the outcome of every row, its changes, errors and notices, the rows needing confirmation and the commit with its row versions.
 *
 * The browser runs it for the preview and the server runs it again, on rows it has just read, as the authority for the check and the commit, so the two never disagree. It answers codes and data, never text.
 */

/** Item keys, or a function from a collection's name to its own when they differ. */
export type KeysByCollection = ReadonlyArray<string> | ((collection: string) => ReadonlyArray<string>);

/** The rules an import of particular collections adds to the planner's. Each step writes into the working rows. */
export type ImportRules = {
  /** The keys the rules decide, which the merge leaves as stored. */
  plannerKeys?: KeysByCollection;
  /** The lists of references that are links between rows. The links a file leaves out are removed only when the admin chooses it; any other list is replaced whole. */
  linkKeys?: KeysByCollection;
  /** The order changes are listed in. @defaultValue the order of the collections' fields */
  changeOrder?: ReadonlyArray<string>;
  /** The key whose change can make a stored value invalid, such as a type. */
  decidingKey?: string;
  /** The collections whose missing rows the rules create or refuse themselves when an item refers to them. */
  resolves?: ReadonlyArray<string>;
  /**
   * Complete a merged item before it is checked.
   * @param planned - The row.
   */
  adjust?: (planned: PlanningRow) => void;
  /**
   * The problems of an item that its schema accepts and that is new or changed.
   * @param planned - The row.
   */
  itemIssues?: (planned: PlanningRow) => ReadonlyArray<ItemIssue>;
  /**
   * Decide what the file leaves to the rules, after every row was merged and checked: more errors and notices, values such as a status, and rows the import creates by itself.
   * @param rows - The rows of the file.
   * @returns Every row in the order the plan lists them.
   */
  complete?: (rows: Array<PlanningRow>) => Array<PlanningRow>;
  /**
   * Set `confirm` on the rows that need it, and `meaningChanged` on those the write must state as confirmed, once every row has its outcome.
   * @param rows - Every row.
   */
  confirm?: (rows: ReadonlyArray<PlanningRow>) => void;
  /**
   * The notices about the file as a whole, asked once every row has its changes and its outcome.
   * @param rows - Every row.
   */
  fileNotices?: (rows: ReadonlyArray<PlanningRow>) => ReadonlyArray<ImportNotice>;
  /**
   * What the commit writes for a row, when it is not the item as the shared planner makes it.
   * @param planned - The row, which is created or updated.
   * @param item - The planner's item.
   */
  commitItem?: (planned: PlanningRow, item: ImportCommitItem) => ImportCommitItem;
  /**
   * The versions of the rows a row's item writes besides its own, such as its nominations.
   * @param planned - The row, which is created or updated.
   */
  versions?: (planned: PlanningRow) => ReadonlyArray<ImportRowVersion>;
};

/** What {@link planImport} reads. */
export type PlanInput = {
  format: InterchangeFormat;
  /** The import's patch. */
  patch: AnyImportPatch;
  stored: ImportStoredRows;
  /** The project's locales, default first. */
  locales: ReadonlyArray<string>;
  defaultLocale: string;
  /** Whether the links the file leaves out are removed. @defaultValue false */
  removeLinks?: boolean;
  rules?: ImportRules;
};

/**
 * Plan an import.
 *
 * Each item of the patch is matched by collection and external id to its stored row and merged with it; the merged item is validated whole with the collection's schema and its references are checked against the project and the file. The rules' own steps follow, then the notices. A row with any issue is an error; a row with no stored match is a create; one whose merge changes nothing is unchanged; any other is an update. The commit carries whole items for creates and, for updates, the external id with only the changed values (a cleared value as `null`), and the stored version of every touched row, `null` for each created external id. The commit is `null` when any row has an error or no row would change.
 * @param input - See {@link PlanInput}.
 * @returns The plan.
 */
export function planImport({
  format,
  patch,
  stored,
  locales,
  defaultLocale,
  removeLinks = false,
  rules = {}
}: PlanInput): ImportPlan {
  const { decidingKey } = rules;
  let leftOutLinks = 0;
  const options = { locales, defaultLocale };
  const shape = changeShape(format, rules.changeOrder);
  const collections = collectionsOf(format);
  const storedByName = new Map(
    collections.map(([name]) => [
      name,
      new Map(stored.items[name].map((entry) => [String(entry.item.external_id), entry]))
    ])
  );
  /** How many items of the file name each external id, by collection. */
  const fileIds = new Map(
    collections.map(([name]) => {
      const counts = new Map<string, number>();
      for (const { item } of entriesOf(patch, name))
        counts.set(item.external_id, (counts.get(item.external_id) ?? 0) + 1);
      return [name, counts];
    })
  );

  /** Whether a reference names a row of the project or of the file. */
  function resolves(to: string, externalId: string): boolean {
    if (rules.resolves?.includes(to)) return true;
    const own = storedByName.get(to);
    if (own) return own.has(externalId) || fileIds.get(to)!.has(externalId);
    return Object.hasOwn(stored.references[to] ?? {}, externalId);
  }

  function planEntry(
    name: string,
    collection: InterchangeCollection,
    entry: ImportEntry<AnyInterchangeItem>
  ): PlanningRow {
    const { item, source, paths } = entry;
    const externalId = item.external_id;
    const storedEntry = storedByName.get(name)!.get(externalId);
    const storedItem = storedEntry?.item;
    const plannerKeys = keysOf(rules.plannerKeys, name);
    const linkKeys = keysOf(rules.linkKeys, name);
    const merge = mergeItem(collection, storedItem, entry, { defaultLocale, plannerKeys, linkKeys, removeLinks });
    leftOutLinks += merge.leftOutLinks.reduce((sum, { ids }) => sum + ids.length, 0);
    const nameKey = Object.hasOwn(collection.fields, 'name') ? 'name' : collection.localizedKeys[0];
    const storedName = storedItem?.[nameKey] as LocalizedString | undefined;
    const fileName = fileTexts(item[nameKey]);
    const planned: PlanningRow = {
      collection: name,
      patchItem: item,
      paths,
      stored: storedEntry,
      merged: merge.merged,
      cleared: merge.cleared,
      row: {
        kind: collection.kind,
        externalId,
        source,
        outcome: 'unchanged',
        changes: [],
        issues: [],
        notices: [
          ...merge.noticeCandidates.map(({ code, ref, column }) => ({
            code,
            params: { ref },
            ...(column ? { column } : {})
          })),
          ...merge.leftOutLinks.map(({ key, ids }) => ({
            code: removeLinks ? 'linksRemoved' : 'linksKept',
            params: { ref: { at: 'field', field: key }, ids }
          }))
        ],
        names: { ...(fileName ? { file: fileName } : {}), ...(storedName ? { stored: storedName } : {}) }
      }
    };
    rules.adjust?.(planned);
    const { merged } = planned;
    const issues = planned.row.issues;
    issues.push(...merge.issues.map((issue) => locateIssue(issue, planned, { fromFile: true })));
    if (fileIds.get(name)!.get(externalId)! > 1)
      issues.push(
        locateIssue(
          { code: 'duplicate_external_id', path: ['external_id'], params: { external_id: externalId } },
          planned,
          { fromFile: true }
        )
      );
    if (source.namedOnly && !storedEntry) {
      issues.push(
        locateIssue({ code: 'unresolved_reference', path: ['external_id'], params: { id: externalId } }, planned, {
          fromFile: true
        })
      );
      return planned;
    }
    const parsed = collection.schema.safeParse(merged, { reportInput: true });
    if (!parsed.success)
      issues.push(
        ...issuesFromZod(parsed.error.issues, format.forbiddenKeys).map((issue) =>
          locateIssue(missingAsType(issue, merged), planned, { decidingKey })
        )
      );
    else if (
      rules.itemIssues &&
      !isUnchanged(shape, storedItem, merged, { ...options, recordPairs: planned.recordPairs })
    )
      issues.push(...rules.itemIssues(planned).map((issue) => locateIssue(issue, planned, { decidingKey })));
    issues.push(
      ...referenceIssues(collection, merged, resolves).map((issue) => locateIssue(issue, planned, { decidingKey }))
    );
    return planned;
  }

  const fileRows = collections.flatMap(([name, collection]) =>
    entriesOf(patch, name).map((entry) => planEntry(name, collection, entry))
  );
  const planning = rules.complete?.(fileRows) ?? fileRows;
  addCellNotices(format, planning, stored.items, defaultLocale);
  for (const { row, stored: storedEntry, merged, recordPairs } of planning) {
    row.changes = fieldChanges(shape, storedEntry?.item, merged, { ...options, recordPairs });
    row.outcome =
      row.issues.length > 0 ? 'error' : !storedEntry ? 'create' : row.changes.length === 0 ? 'unchanged' : 'update';
  }
  rules.confirm?.(planning);

  const fileNotices = [...attachParseNotices(planning, patch.notices), ...(rules.fileNotices?.(planning) ?? [])];
  if (stored.unservedLocales?.length)
    fileNotices.push({ code: 'storedUnservedLocales', params: { languages: [...stored.unservedLocales] } });

  const rows = planning.map(({ row }) => row);
  const absentCount = collections.reduce((sum, [name]) => {
    const named = fileIds.get(name)!;
    return sum + [...storedByName.get(name)!.keys()].filter((externalId) => !named.has(externalId)).length;
  }, 0);
  const confirmSet = rows.filter(({ confirm }) => confirm).map(({ externalId }) => externalId);

  return {
    rows,
    fileNotices,
    absentCount,
    leftOutLinks,
    summary: {
      create: count(rows, 'create'),
      update: count(rows, 'update'),
      confirm: confirmSet.length,
      unchanged: count(rows, 'unchanged'),
      errors: count(rows, 'error'),
      notices: fileNotices.length + rows.reduce((sum, { notices }) => sum + notices.length, 0)
    },
    confirmSet,
    commit: buildCommit(format, planning, rules)
  };
}

function keysOf(keys: KeysByCollection | undefined, collection: string): ReadonlyArray<string> | undefined {
  return typeof keys === 'function' ? keys(collection) : keys;
}

/** A required key the merge left absent as `invalid_type`, the code a missing value answers, whatever its schema (an enum answers `invalid_value`). */
function missingAsType(issue: InterchangeIssue, merged: ImportItem): InterchangeIssue {
  const [key] = issue.path;
  if (issue.path.length !== 1 || typeof key !== 'string' || merged[key] !== undefined || issue.code !== 'invalid_value')
    return issue;
  return { code: 'invalid_type', path: issue.path };
}

/** The references of an item that name no row. */
function referenceIssues(
  { fields }: InterchangeCollection,
  merged: ImportItem,
  resolves: (to: string, externalId: string) => boolean
): Array<ItemIssue> {
  return Object.entries(fields).flatMap(([key, { reference, members }]) => {
    if (members)
      return ((merged[key] ?? []) as Array<ImportItem>).flatMap((record, index) =>
        Object.entries(members).flatMap(([member, { reference: to }]) => {
          const id = record[member];
          return to && typeof id === 'string' && !resolves(to.to, id)
            ? [{ code: 'unresolved_reference' as const, path: [key, index, member], params: { id } }]
            : [];
        })
      );
    if (!reference) return [];
    const value = merged[key];
    const ids = Array.isArray(value) ? value : [value];
    return ids.flatMap((id: unknown, index) =>
      typeof id === 'string' && !resolves(reference.to, id)
        ? [
            {
              code: 'unresolved_reference' as const,
              path: Array.isArray(value) ? [key, index] : [key],
              params: { id }
            }
          ]
        : []
    );
  });
}

/**
 * Put each notice of the parse on its row: a notice with a table row on the item from that row, a `scientificId` notice from a JSON file on the item with its external id. The rest are the file's notices.
 * @returns The file's notices.
 */
function attachParseNotices(
  planning: ReadonlyArray<PlanningRow>,
  notices: AnyImportPatch['notices']
): Array<ImportNotice> {
  const fileNotices: Array<ImportNotice> = [];
  if (notices.length === 0) return fileNotices;
  const byRow = new Map(planning.map((planned) => [planned.row.source?.row, planned]));
  for (const { code, row, column, params } of notices) {
    const notice: ImportNotice = { code, params: { ...params }, ...(column === undefined ? {} : { column }) };
    const target =
      row !== undefined
        ? byRow.get(row)
        : code === 'scientificId'
          ? planning.find(({ row: planned }) => planned.externalId === params.external_id)
          : undefined;
    if (target) target.row.notices.push(notice);
    else fileNotices.push(notice);
  }
  return fileNotices;
}

/** The file's texts of a localized value, without clear tokens and empty texts; `undefined` when none is left. */
function fileTexts(value: unknown): LocalizedString | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '' && !isClearToken(entry[1])
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** The number of rows with an outcome. */
function count(rows: ReadonlyArray<ImportPlanRow>, outcome: ImportPlanRow['outcome']): number {
  return rows.filter((row) => row.outcome === outcome).length;
}

/** The commit of a plan, or `null` when a row has an error or no row changes. */
function buildCommit(
  format: InterchangeFormat,
  planning: ReadonlyArray<PlanningRow>,
  { commitItem, versions: ownVersions }: ImportRules
): ImportCommit | null {
  if (planning.some(({ row }) => row.outcome === 'error')) return null;
  const touched = planning.filter(({ row }) => row.outcome === 'create' || row.outcome === 'update');
  if (touched.length === 0) return null;

  const names = Object.keys(format.collections);
  const whole = bulkImportItems(
    format,
    Object.fromEntries(
      names.map((name) => [name, touched.filter(({ collection }) => collection === name).map(({ merged }) => merged)])
    )
  );
  const items = Object.fromEntries(
    names.map((name) => [
      name,
      touched
        .filter(({ collection }) => collection === name)
        .map((planned, index) => {
          const { row } = planned;
          const item = row.outcome === 'create' ? whole[name][index] : changedValues(whole[name][index], row);
          return commitItem ? commitItem(planned, item) : item;
        })
    ])
  );
  const versions = touched.flatMap((planned) => [
    {
      kind: format.collections[planned.collection].kind,
      external_id: planned.row.externalId,
      updated_at: planned.stored?.updated_at ?? null
    },
    ...(ownVersions?.(planned) ?? [])
  ]);
  const confirmed = touched.filter(({ meaningChanged }) => meaningChanged).map(({ row }) => row.externalId);
  return { items, versions, confirmed };
}

/** An update's item: the external id and each changed value whole, a removed one as `null`. */
function changedValues(whole: ImportItem, row: ImportPlanRow): ImportCommitItem {
  const item: ImportCommitItem = { external_id: row.externalId };
  for (const { ref } of row.changes) {
    const field = fieldOfRef(ref);
    item[field] = Object.hasOwn(whole, field) ? whole[field] : null;
  }
  return item;
}
