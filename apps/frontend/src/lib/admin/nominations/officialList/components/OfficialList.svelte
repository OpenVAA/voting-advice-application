<!--@component

# Official list

An official nomination list compared with the project, and the nominations confirmed, corrected and added from it.

- **File:** a CSV or Excel file, read in the browser. Its identifiers are sent to be looked up at each comparison, and stored nowhere.
- **Mapping:** which column holds what and what the rows are matched by, guessed from the header or taken from the last list. It is remembered by the header's texts, and only when the first row is a header.
- **Result:** the rows by state. Nothing is written until a section's button is pressed and confirmed; each batch is written whole or not at all, and the comparison is then made again. A choice that moves a row to another section is announced, and focus stays where the row was. Leaving with choices that are not written yet is asked about.
- **Not in the list:** the stored nominations no row is of, unconfirmed only by choice.

### Properties

- `data`: what a list is compared with, read again after each write.
- `storageKey`: the key the mapping is remembered under.

### Tracking events

- `adminOfficialList_saved`: sent with the number of changes `written`, once per press of a button that wrote any.
-->

<script lang="ts">
  import {
    OFFICIAL_LIST_MAX_CHANGES,
    OFFICIAL_LIST_MAX_ROWS,
    OFFICIAL_LIST_MAX_VALUE_LENGTH,
    PERSONAL_IDENTIFIER_KINDS
  } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { IMPORT_LIMITS } from '#lib/admin/collections/import/readImportFile.ts';
  import { AdminDialog, LeaveDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Expander } from '#lib/components/expander/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { localStorageState } from '#lib/contexts/utils/persistedState.svelte.ts';
  import { refreshAll } from '$app/navigation';
  import AbsentSection from './AbsentSection.svelte';
  import ListMapping from './ListMapping.svelte';
  import ListSection from './ListSection.svelte';
  import UnknownValues from './UnknownValues.svelte';
  import { nominationRefusalKey } from '../../labels';
  import { columnsOf, criteriaOf, guessMapping, headersOf, isAge, isHeaderRow, rowsOf } from '../columns';
  import { changeOf, compareList, fullNameOf } from '../compareList';
  import { listLabelsOf, rowNameOf } from '../listLabels';
  import { ROW_STATUSES } from '../officialList.type';
  import { LIST_ACCEPT, readListFile } from '../readListFile';
  import type { OfficialListMatch, PersonalIdentifierKind } from '@openvaa/app-shared';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { ActionResult } from '$app/forms';
  import type { CompareInput } from '../compareList';
  import type {
    ColumnMapping,
    ComparedRow,
    ListComparison,
    ListCriterion,
    ListTable,
    OfficialListChange,
    RowChoice,
    RowStatus,
    ValueChoices,
    ValueField
  } from '../officialList.type';
  import type { OfficialListProps } from './OfficialList.type';

  let { data, storageKey }: OfficialListProps = $props();

  // `t` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, track } = ctx;

  /** What is kept for the next list: the headers and the project's names, and nothing of a person. */
  type Remembered = { headers: Record<string, string>; criteria: Array<ListCriterion>; values: ValueChoices };
  const NOTHING: Remembered = { headers: {}, criteria: [], values: { constituency: {}, party: {} } };
  // svelte-warning: accepted — the storage key names the project, which does not change while the page is open.
  // svelte-ignore state_referenced_locally
  const remembered = localStorageState<Remembered>(storageKey, NOTHING);

  let table = $state.raw<ListTable | undefined>();
  let mapping = $state.raw<ColumnMapping>({});
  let criteria = $state.raw<Array<ListCriterion>>([]);
  /** What the rows were compared by, once the comparison was asked for. */
  let asked = $state.raw<Pick<CompareInput, 'rows' | 'criteria' | 'matches' | 'unidentified'> | undefined>();
  let choices = $state.raw<Record<number, RowChoice>>({});
  let fileError = $state('');
  let busy = $state<'compare' | 'write' | undefined>();
  let notice = $state.raw<{ tone: StatusBannerTone; text: string } | undefined>();
  /** Where the last choice took its row, for a screen reader. */
  let announcement = $state('');
  let summary = $state<HTMLElement | undefined>();
  /** The row a candidate is being chosen for, and its place in its section. */
  let picking = $state.raw<{ compared: ComparedRow; place: number } | undefined>();
  let pickedCandidate = $state('');
  let pickDialog = $state<AdminDialog | undefined>();

  const comparison = $derived(
    asked && compareList({ ...asked, data, choices, valueChoices: remembered.current.values })
  );
  const sections = $derived(Map.groupBy(comparison?.rows ?? [], ({ status }) => status));
  const labels = $derived(listLabelsOf(data, ctx.locale));
  const numberFormat = $derived(new Intl.NumberFormat(ctx.locale));

  /** The candidates to choose from for one row, each with what tells two of one name apart. */
  const candidateOptions = $derived(
    data.candidates.map(({ id, external_id }) => ({
      value: id,
      label: labels.candidateName(id),
      description: [labels.nominationLine(id), external_id].filter(Boolean).join(', ')
    }))
  );

  async function handleFile(
    event: Event & { currentTarget: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement }
  ): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    table = asked = notice = undefined;
    choices = {};
    fileError = announcement = '';
    if (!file) return;
    const read = await readListFile(file);
    if (read.type === 'refused') {
      fileError = t(read.key, read.params);
      return;
    }
    const last = columnsOf(remembered.current.headers, read.table.header);
    mapping = last ?? guessMapping(read.table.header);
    criteria = criteriaOf(mapping).filter((criterion) => !last || remembered.current.criteria.includes(criterion));
    table = read.table;
  }

  /** Look the list's identifiers up and compare its rows with the project. */
  async function compare(): Promise<void> {
    if (!table || busy) return;
    busy = 'compare';
    notice = undefined;
    const rows = rowsOf(table, mapping);
    const matches: Partial<Record<PersonalIdentifierKind, Map<number, Array<string>>>> = {};
    const unidentified: Partial<Record<PersonalIdentifierKind, Set<string>>> = {};
    for (const kind of PERSONAL_IDENTIFIER_KINDS) {
      if (!criteria.includes(kind)) continue;
      const given = rows.filter(({ identifiers }) => identifiers[kind]);
      const result = await postAction('match', {
        kind,
        // The election whose date an age is counted on.
        ...(kind === 'birth_date' && { election: data.election.id }),
        // An identifier longer than any there is names nobody.
        values: JSON.stringify(
          given.map(({ identifiers }) => identifiers[kind]!.slice(0, OFFICIAL_LIST_MAX_VALUE_LENGTH))
        )
      });
      if (result?.type !== 'success' || !result.data) {
        busy = undefined;
        const ages = kind === 'birth_date' && given.some(({ identifiers }) => isAge(identifiers.birth_date!));
        notice = { tone: 'error', text: t(`adminApp.officialList.${ages ? 'compareFailedAge' : 'compareFailed'}`) };
        return;
      }
      const match = result.data as unknown as OfficialListMatch;
      matches[kind] = new Map(match.matches.map(({ index, ids }) => [given[index].index, ids]));
      unidentified[kind] = new Set(match.unidentified);
    }
    // The first row of a file without a header is a person's.
    if (isHeaderRow(table.header)) {
      const headers = headersOf(mapping, table.header);
      remembered.update((current) => ({ ...current, headers, criteria }));
    }
    asked = { rows, criteria, matches, unidentified };
    choices = {};
    announcement = '';
    busy = undefined;
  }

  /** Change what the list is compared by: what was found is no longer of it. */
  function changeMapping(next: { mapping: ColumnMapping; criteria: Array<ListCriterion> }): void {
    ({ mapping, criteria } = next);
    asked = undefined;
  }

  function choose(next: Record<number, RowChoice | undefined>): void {
    choices = Object.fromEntries(
      Object.entries({ ...choices, ...next }).filter((entry): entry is [string, RowChoice] => entry[1] !== undefined)
    );
  }

  /** Take choices an administrator made, and say where they took their rows. */
  function settle(next: Record<number, RowChoice | undefined>): void {
    choose(next);
    const [index, ...others] = Object.keys(next).map(Number);
    const moved = comparison?.rows.find(({ row }) => row.index === index);
    if (!moved) return;
    announcement = others.length
      ? t('adminApp.officialList.choose.movedMany', { count: numberFormat.format(others.length + 1) })
      : t('adminApp.officialList.choose.moved', {
          name: rowNameOf(moved.row, t),
          section: t(`adminApp.officialList.statuses.${moved.status}`)
        });
  }

  /**
   * Give focus a place when the control that had it is gone with its row: the first button of the row now at the old one's place, else the section's heading, else the summary.
   * @param status - The section the row was in.
   * @param place - The row's place in it.
   */
  async function restoreFocus(status: RowStatus | 'absent', place: number): Promise<void> {
    await tick();
    if (document.activeElement !== document.body) return;
    const section = document.getElementById(`official-list-${status}`);
    const button = section?.querySelectorAll('tbody tr')[place]?.querySelector('button');
    (button ?? section?.querySelector('h2') ?? summary)?.focus();
  }

  function pick(compared: ComparedRow, place: number): void {
    picking = { compared, place };
    pickedCandidate = '';
    pickDialog?.openModal();
  }

  function chooseValue(field: ValueField, key: string, id: string | undefined): void {
    remembered.update((current) => {
      const { [key]: _, ...rest } = current.values[field];
      const values = { ...current.values, [field]: id === undefined ? rest : { ...rest, [key]: id } };
      return { ...current, values };
    });
  }

  function refusalText(result: ActionResult | null, name: string | undefined): string {
    const reason = result?.type === 'failure' ? result.data?.reason : undefined;
    if (typeof reason !== 'string' || !name) return t('adminApp.officialList.writeFailed');
    return t('adminApp.officialList.writeRefused', { name, reason: t(nominationRefusalKey({ reason })) });
  }

  /**
   * Write changes in batches, each whole or not at all, then read the project again. The first refused batch ends it.
   * @returns The refusal when nothing was written.
   */
  async function write(
    changes: ReadonlyArray<{ change: OfficialListChange; name: string; index?: number }>
  ): Promise<string | void> {
    if (busy || !changes.length) return;
    busy = 'write';
    let written = 0;
    let refusal = '';
    const created: Record<number, RowChoice> = {};
    for (let start = 0; start < changes.length && !refusal; start += OFFICIAL_LIST_MAX_CHANGES) {
      const batch = changes.slice(start, start + OFFICIAL_LIST_MAX_CHANGES);
      const result = await postAction('apply', { changes: JSON.stringify(batch.map(({ change }) => change)) });
      if (result?.type === 'success' && result.data) {
        written += batch.length;
        const ids = result.data.created as Array<string>;
        batch
          .filter(({ change }) => change.action === 'create')
          .forEach(({ index }, place) => (created[index!] = { candidateId: ids[place] }));
      } else {
        const place = result?.type === 'failure' ? Number(result.data?.index) : NaN;
        refusal = refusalText(result, batch[place]?.name);
      }
    }
    if (written) track('adminOfficialList_saved', { written });
    await refreshAll();
    choose(created);
    busy = undefined;
    if (!written) return refusal;
    notice = refusal
      ? { tone: 'warning', text: t('adminApp.officialList.partlyWritten', { count: written, refusal }) }
      : { tone: 'success', text: t('adminApp.officialList.written', { count: written }) };
  }

  async function writeRows(status: RowStatus, rows: ReadonlyArray<ComparedRow>): Promise<string | void> {
    const refusal = await write(
      rows.flatMap((compared) => {
        const change = changeOf(compared, data.election.id);
        const { row, candidate } = compared;
        const name = row.name || (candidate && fullNameOf(candidate)) || rowNameOf(row, t);
        return change ? [{ change, index: row.index, name }] : [];
      })
    );
    if (!refusal) void restoreFocus(status, 0);
    return refusal;
  }

  async function unconfirm(rows: ListComparison['absent']): Promise<string | void> {
    const refusal = await write(
      rows.map(({ nomination: { id, updated_at }, candidate }) => ({
        change: { action: 'unconfirm', id, version: updated_at },
        name: labels.candidateName(candidate.id)
      }))
    );
    if (!refusal) void restoreFocus('absent', 0);
    return refusal;
  }

  /** Whether a choice was made for a row that is not published yet, and would be lost with the page. */
  function hasUnwrittenChoices(): boolean {
    if (busy === 'write') return false;
    return Boolean(comparison?.rows.some(({ row, status }) => choices[row.index] && status !== 'published'));
  }
</script>

<FormField
  type="file"
  label={t('adminApp.officialList.file.label')}
  hint={t('adminApp.officialList.file.hint', {
    maxMb: IMPORT_LIMITS.maxBytes / 1024 / 1024,
    maxRows: OFFICIAL_LIST_MAX_ROWS
  })}
  accept={LIST_ACCEPT.join(',')}
  error={fileError}
  disabled={busy !== undefined}
  onchange={(event) => void handleFile(event)}
  data-testid="admin-list-file" />

{#if table}
  <ListMapping
    {table}
    {mapping}
    {criteria}
    partyNeeded={data.election.parent_required}
    constituencyNeeded={data.constituencies.length > 1}
    busy={busy === 'compare'}
    onChange={changeMapping}
    onCompare={() => void compare()} />
{/if}

<StatusBanner
  mode={notice && notice.tone !== 'success' ? 'alert' : 'live'}
  tone={notice?.tone}
  message={notice?.text}
  dismissible
  dismissKey={notice}
  data-testid="admin-list-notice" />

<!-- Both regions are mounted while empty too, so that a screen reader announces the text put in them. -->
<p role="status" class="sr-only" data-testid="admin-list-moved">{announcement}</p>
<p bind:this={summary} role="status" tabindex="-1" class="text-lg">
  {#if comparison}
    <span data-testid="admin-list-summary">
      {t('adminApp.officialList.summary', {
        rows: numberFormat.format(comparison.rows.length),
        confirmed: numberFormat.format(sections.get('published')?.length ?? 0)
      })}
    </span>
  {/if}
</p>

{#if asked && comparison}
  <nav aria-label={t('adminApp.officialList.jump')} data-testid="admin-list-jump">
    <ul class="gap-x-lg gap-y-sm flex list-none flex-wrap p-0">
      {#each ROW_STATUSES.filter((status) => sections.has(status)) as status (status)}
        <li>
          <a class="link" href="#official-list-{status}">
            {t(`adminApp.officialList.statuses.${status}`)} ({numberFormat.format(sections.get(status)?.length ?? 0)})
          </a>
        </li>
      {/each}
      <li>
        <a class="link" href="#official-list-absent">
          {t('adminApp.officialList.absent.title')} ({numberFormat.format(comparison.absent.length)})
        </a>
      </li>
    </ul>
  </nav>

  {#each PERSONAL_IDENTIFIER_KINDS as kind (kind)}
    {@const without = [...(asked.unidentified[kind] ?? [])]}
    {#if without.length}
      {@const title = t(`adminApp.officialList.unidentified.${kind}`, { count: without.length })}
      <Expander {title} data-testid="admin-list-unidentified-{kind}">
        <p>{t('adminApp.officialList.unidentified.hint')}</p>
        <!-- svelte-warning: accepted — a region that scrolls must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          role="region"
          aria-label={title}
          tabindex="0"
          class="mt-sm focus-visible:outline-primary max-h-[50vh] overflow-y-auto focus-visible:outline-2">
          <ul class="ms-lg list-disc">
            {#each without as id (id)}
              <li>{labels.candidateName(id)}</li>
            {/each}
          </ul>
        </div>
      </Expander>
    {/if}
  {/each}

  {#if comparison.valueTexts.constituency.length || comparison.valueTexts.party.length}
    <UnknownValues valueTexts={comparison.valueTexts} {data} {labels} onChoose={chooseValue} />
  {/if}

  {#each ROW_STATUSES as status (status)}
    {@const rows = sections.get(status)}
    {#if rows}
      <ListSection
        {status}
        {rows}
        {labels}
        {choices}
        busy={busy !== undefined}
        onChoose={(next, place) => {
          settle(next);
          void restoreFocus(status, place);
        }}
        onPick={pick}
        onWrite={(written) => writeRows(status, written)} />
    {/if}
  {/each}

  <AbsentSection absent={comparison.absent} {labels} busy={busy !== undefined} onUnconfirm={unconfirm} />
{/if}

<LeaveDialog
  isActive={hasUnwrittenChoices}
  keep={() => summary?.focus()}
  title={t('adminApp.officialList.leave.title')}
  confirmLabel={t('adminApp.officialList.leave.confirm')}
  confirmTestId="admin-list-leave-confirm">
  <p>{t('adminApp.officialList.leave.body')}</p>
</LeaveDialog>

<!-- bind: keep — pickDialog is a $state single ref; opened by a row's button -->
<AdminDialog
  bind:this={pickDialog}
  title={t('adminApp.officialList.choose.title', { name: picking ? rowNameOf(picking.compared.row, t) : '' })}
  confirmLabel={t('adminApp.officialList.choose.this')}
  confirmDisabled={!pickedCandidate}
  onConfirm={() => {
    if (picking) settle({ [picking.compared.row.index]: { candidateId: pickedCandidate } });
  }}
  onClose={() => {
    if (picking) void restoreFocus(picking.compared.status, picking.place);
  }}>
  <Picker
    label={t('adminApp.officialList.choose.candidate')}
    options={candidateOptions}
    bind:value={pickedCandidate}
    inputTestId="admin-list-candidate" />
  {#if picking?.compared.row.name}
    <p>{t('adminApp.officialList.choose.createHint')}</p>
    <Button
      type="button"
      class="w-auto"
      text={t('adminApp.officialList.choose.create')}
      onclick={() => {
        if (picking) settle({ [picking.compared.row.index]: 'create' });
        pickDialog?.closeModal();
      }}
      data-testid="admin-list-create" />
  {/if}
</AdminDialog>
