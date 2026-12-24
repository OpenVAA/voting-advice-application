<!--@component

# Official list

An official nomination list compared with the project, and the nominations confirmed, corrected and added from it.

- **File:** a CSV or Excel file, read in the browser. Its identifiers are sent once, to be looked up, and stored nowhere.
- **Mapping:** which column holds what and what the rows are matched by, guessed from the header or taken from the last list.
- **Result:** the rows by state. Nothing is written until a section's button is pressed and confirmed; each batch is written whole or not at all, and the comparison is then made again.
- **Not in the list:** the stored nominations no row is of, unconfirmed only by choice.

### Properties

- `data`: what a list is compared with, read again after each write.
- `storageKey`: the key the mapping is remembered under.
-->

<script lang="ts">
  import { OFFICIAL_LIST_MAX_CHANGES, PERSONAL_IDENTIFIER_KINDS } from '@openvaa/app-shared';
  import { IMPORT_LIMITS } from '#lib/admin/collections/import/readImportFile.ts';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { isKeyOf } from '#lib/admin/utils/isKeyOf.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Expander } from '#lib/components/expander/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { localStorageState } from '#lib/contexts/utils/persistedState.svelte.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { refreshAll } from '$app/navigation';
  import ListMapping from './ListMapping.svelte';
  import ListSection from './ListSection.svelte';
  import { NOMINATION_REFUSAL_KEYS } from '../../labels';
  import { columnsOf, criteriaOf, guessMapping, headersOf, rowsOf } from '../columns';
  import { changeOf, compareList, fullNameOf } from '../compareList';
  import { ROW_STATUSES } from '../officialList.type';
  import { LIST_ACCEPT, readListFile } from '../readListFile';
  import type { OfficialListMatch, PersonalIdentifierKind } from '@openvaa/app-shared';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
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
    ValueChoices
  } from '../officialList.type';
  import type { OfficialListProps } from './OfficialList.type';

  let { data, storageKey }: OfficialListProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  /** What is kept for the next list: the headers and the project's names, and nothing of a person. */
  type Remembered = { headers: Record<string, string>; criteria: Array<ListCriterion>; values: ValueChoices };
  const NOTHING: Remembered = { headers: {}, criteria: [], values: { constituency: {}, party: {} } };
  // svelte-ignore state_referenced_locally -- the page is of one project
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
  let picking = $state.raw<ComparedRow | undefined>();
  let pickedCandidate = $state('');
  let pickDialog = $state<AdminDialog | undefined>();
  let absentDialog = $state<ConfirmDialog | undefined>();
  let absentPicked = $state.raw<ReadonlySet<string>>(new Set());

  const comparison = $derived(
    asked && compareList({ ...asked, data, choices, valueChoices: remembered.current.values })
  );
  const sections = $derived(Map.groupBy(comparison?.rows ?? [], ({ status }) => status));
  const candidateNames = $derived(new Map(data.candidates.map((candidate) => [candidate.id, fullNameOf(candidate)])));
  const absent = $derived(comparison?.absent ?? []);
  const absentSelected = $derived(
    absent.filter(({ nomination }) => nomination.confirmed && absentPicked.has(nomination.id))
  );

  /** The candidates to choose from for one row, each with what tells two of one name apart. */
  const candidateOptions = $derived.by(() => {
    const described = Map.groupBy(data.nominations, ({ candidate_id }) => candidate_id);
    const places = new Map([...data.constituencies, ...data.organizations].map((item) => [item.id, nameOf(item)]));
    return data.candidates.map(({ id, external_id }) => ({
      value: id,
      label: candidateNames.get(id) || '–',
      description: [
        ...(described.get(id) ?? []).flatMap(({ constituency_id, organization_id }) => [
          places.get(constituency_id ?? ''),
          places.get(organization_id ?? '')
        ]),
        external_id
      ]
        .filter(Boolean)
        .join(', ')
    }));
  });

  const absentColumns: Array<AdminColumn<ListComparison['absent'][number]>> = $derived([
    { id: 'name', header: t('adminApp.officialList.columns.name'), cell: absentNameCell, rowHeader: true },
    { id: 'nomination', header: t('adminApp.officialList.columns.project'), cell: absentNominationCell },
    { id: 'state', header: t('adminApp.contestants.columns.confirmed'), cell: absentStateCell }
  ]);

  function nameOf({ name, short_name }: { name: object | null; short_name: object | null }): string {
    return translate(name as never, ctx.locale) || translate(short_name as never, ctx.locale) || '–';
  }

  async function handleFile(
    event: Event & { currentTarget: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement }
  ): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    table = asked = notice = undefined;
    choices = {};
    fileError = '';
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
        // An identifier longer than any there is names nobody.
        values: JSON.stringify(given.map(({ identifiers }) => identifiers[kind]!.slice(0, 64)))
      });
      if (result?.type !== 'success' || !result.data) {
        busy = undefined;
        notice = { tone: 'error', text: t('adminApp.officialList.compareFailed') };
        return;
      }
      const match = result.data as unknown as OfficialListMatch;
      matches[kind] = new Map(match.matches.map(({ index, ids }) => [given[index].index, ids]));
      unidentified[kind] = new Set(match.unidentified);
    }
    remembered.update((current) => ({ ...current, headers: headersOf(mapping, table!.header), criteria }));
    asked = { rows, criteria, matches, unidentified };
    choices = {};
    busy = undefined;
  }

  /** What compares the list by is changed: what was found is no longer of it. */
  function changeMapping(): void {
    asked = undefined;
  }

  function choose(next: Record<number, RowChoice | undefined>): void {
    choices = Object.fromEntries(
      Object.entries({ ...choices, ...next }).filter((entry): entry is [string, RowChoice] => entry[1] !== undefined)
    );
  }

  function pick(row: ComparedRow): void {
    picking = row;
    pickedCandidate = '';
    pickDialog?.openModal();
  }

  function chooseValue(field: 'constituency' | 'party', key: string, id: string): void {
    remembered.update((current) => {
      const { [key]: _, ...rest } = current.values[field];
      const values = { ...current.values, [field]: id === 'unset' ? rest : { ...rest, [key]: id } };
      return { ...current, values };
    });
  }

  function refusalText(result: ActionResult | null, name: string | undefined): string {
    const reason = result?.type === 'failure' ? result.data?.reason : undefined;
    if (typeof reason !== 'string' || !name) return t('adminApp.officialList.writeFailed');
    const key = isKeyOf(NOMINATION_REFUSAL_KEYS, reason)
      ? NOMINATION_REFUSAL_KEYS[reason]
      : 'adminApp.contestants.refusals.failure';
    return t('adminApp.officialList.writeRefused', { name, reason: t(key) });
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
    await refreshAll();
    choose(created);
    busy = undefined;
    if (!written) return refusal;
    notice = refusal
      ? { tone: 'warning', text: t('adminApp.officialList.partlyWritten', { count: written, refusal }) }
      : { tone: 'success', text: t('adminApp.officialList.written', { count: written }) };
  }

  function writeRows(rows: ReadonlyArray<ComparedRow>): Promise<string | void> {
    return write(
      rows.flatMap((compared) => {
        const change = changeOf(compared, data.election.id);
        const { row, candidate } = compared;
        return change
          ? [
              {
                change,
                index: row.index,
                name: row.name || candidateNames.get(candidate?.id ?? '') || `${row.index + 1}`
              }
            ]
          : [];
      })
    );
  }

  async function unconfirmAbsent(): Promise<string | void> {
    const refusal = await write(
      absentSelected.map(({ nomination: { id, updated_at }, candidate }) => ({
        change: { action: 'unconfirm', id, version: updated_at },
        name: fullNameOf(candidate)
      }))
    );
    if (!refusal) absentPicked = new Set();
    return refusal;
  }
</script>

{#snippet absentNameCell({ candidate }: ListComparison['absent'][number])}
  <a
    class="link"
    href={getRoute.current({ route: 'AdminAppContestant', entityType: 'candidate', entityId: candidate.id })}>
    {fullNameOf(candidate) || '–'}
  </a>
{/snippet}

{#snippet absentNominationCell({ nomination }: ListComparison['absent'][number])}
  {[
    nomination.election_symbol,
    ...data.constituencies.filter(({ id }) => id === nomination.constituency_id).map(nameOf),
    ...data.organizations.filter(({ id }) => id === nomination.organization_id).map(nameOf)
  ]
    .filter(Boolean)
    .join(' · ')}
{/snippet}

{#snippet absentStateCell({ nomination }: ListComparison['absent'][number])}
  {t(nomination.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}
{/snippet}

<FormField
  type="file"
  label={t('adminApp.officialList.file.label')}
  hint={t('adminApp.officialList.file.hint', {
    maxMb: IMPORT_LIMITS.maxBytes / 1024 / 1024,
    maxRows: IMPORT_LIMITS.maxRows
  })}
  accept={LIST_ACCEPT.join(',')}
  error={fileError}
  disabled={busy !== undefined}
  onchange={(event) => void handleFile(event)}
  data-testid="admin-list-file" />

{#if table}
  <ListMapping
    {table}
    bind:mapping={
      () => mapping,
      (next) => {
        mapping = next;
        changeMapping();
      }
    }
    bind:criteria={
      () => criteria,
      (next) => {
        criteria = next;
        changeMapping();
      }
    }
    partyNeeded={data.election.parent_required}
    constituencyNeeded={data.constituencies.length > 1}
    busy={busy === 'compare'}
    onCompare={() => void compare()} />
{/if}

<StatusBanner
  mode={notice && notice.tone !== 'success' ? 'alert' : 'live'}
  tone={notice?.tone}
  message={notice?.text}
  dismissible
  dismissKey={notice}
  data-testid="admin-list-notice" />

{#if asked && comparison}
  <p role="status" class="text-lg" data-testid="admin-list-summary">
    {t('adminApp.officialList.summary', {
      rows: comparison.rows.length,
      confirmed: sections.get('confirmed')?.length ?? 0
    })}
  </p>

  <nav aria-label={t('adminApp.officialList.jump')} data-testid="admin-list-jump">
    <ul class="gap-x-lg gap-y-sm flex list-none flex-wrap p-0">
      {#each ROW_STATUSES.filter((status) => sections.has(status)) as status (status)}
        <li>
          <a class="link" href="#official-list-{status}">
            {t(`adminApp.officialList.statuses.${status}`)} ({sections.get(status)?.length})
          </a>
        </li>
      {/each}
      <li>
        <a class="link" href="#official-list-absent">
          {t('adminApp.officialList.absent.title')} ({absent.length})
        </a>
      </li>
    </ul>
  </nav>

  {#each PERSONAL_IDENTIFIER_KINDS as kind (kind)}
    {@const without = [...(asked.unidentified[kind] ?? [])]}
    {#if without.length}
      <Expander
        title={t(`adminApp.officialList.unidentified.${kind}`, { count: without.length })}
        data-testid="admin-list-unidentified-{kind}">
        <p>{t('adminApp.officialList.unidentified.hint')}</p>
        <ul class="ml-lg mt-sm max-h-[50vh] list-disc overflow-y-auto">
          {#each without as id (id)}
            <li>{candidateNames.get(id) || '–'}</li>
          {/each}
        </ul>
      </Expander>
    {/if}
  {/each}

  {#if comparison.unknownTexts.constituency.length || comparison.unknownTexts.party.length}
    <section class="gap-md flex flex-col" aria-labelledby="official-list-values" data-testid="admin-list-values">
      <h2 id="official-list-values">{t('adminApp.officialList.values.title')}</h2>
      <p>{t('adminApp.officialList.values.hint')}</p>
      {#each ['constituency', 'party'] as const as field (field)}
        {#each comparison.unknownTexts[field] as { key, text, count } (key)}
          <FormField
            type="select"
            label={t(`adminApp.officialList.values.${field}`, { text: text || '–', count })}
            value="unset"
            onchange={(event) => chooseValue(field, key, event.currentTarget.value)}
            data-testid="admin-list-value-{field}">
            <option value="unset">{t('adminApp.officialList.values.unset')}</option>
            {#if field === 'party' && !data.election.parent_required}
              <option value="">{t('adminApp.officialList.values.noParty')}</option>
            {/if}
            {#each field === 'party' ? data.organizations : data.constituencies as item (item.id)}
              <option value={item.id}>{nameOf(item)}</option>
            {/each}
          </FormField>
        {/each}
      {/each}
    </section>
  {/if}

  {#each ROW_STATUSES as status (status)}
    {@const rows = sections.get(status)}
    {#if rows}
      <ListSection
        {status}
        {rows}
        {data}
        {choices}
        busy={busy !== undefined}
        onChoose={choose}
        onPick={pick}
        onWrite={writeRows} />
    {/if}
  {/each}

  <section
    id="official-list-absent"
    class="gap-md flex flex-col"
    aria-labelledby="official-list-absent-heading"
    data-testid="admin-list-absent">
    <div>
      <h2 id="official-list-absent-heading">{t('adminApp.officialList.absent.title')} ({absent.length})</h2>
      <p>{t(absent.length ? 'adminApp.officialList.absent.hint' : 'adminApp.officialList.absent.none')}</p>
    </div>
    {#if absent.length}
      <SelectionBar
        label={t('adminApp.officialList.absent.title')}
        count={t('adminApp.officialList.selected', { count: absentSelected.length })}
        countId="official-list-absent-count">
        <Button
          type="button"
          color="warning"
          class="w-auto"
          text={t('adminApp.officialList.absent.unconfirm')}
          disabled={!absentSelected.length || busy !== undefined}
          disabledReasonId="official-list-absent-count"
          onclick={() => absentDialog?.openModal()}
          data-testid="admin-list-unconfirm" />
      </SelectionBar>
      <AdminTable
        rows={absent}
        rowId={({ nomination }) => nomination.id}
        columns={absentColumns}
        caption={t('adminApp.officialList.absent.title')}
        regionLabel={t('adminApp.officialList.absent.title')}
        rowTestId="admin-list-absent-row"
        selection={{
          selected: absentPicked,
          label: ({ candidate }) => fullNameOf(candidate),
          selectAllLabel: t('adminApp.officialList.selectAll'),
          isSelectable: ({ nomination }) => nomination.confirmed,
          onChange: (next) => (absentPicked = next)
        }} />
    {/if}
  </section>
{/if}

<!-- bind: keep — both dialogs are $state single refs; opened by the buttons above -->
<ConfirmDialog
  bind:this={absentDialog}
  title={t('adminApp.officialList.absent.unconfirm')}
  confirmLabel={t('adminApp.officialList.absent.unconfirm')}
  destructive
  onConfirm={unconfirmAbsent}>
  <p>{t('adminApp.officialList.absent.unconfirmBody', { count: absentSelected.length })}</p>
</ConfirmDialog>

<AdminDialog
  bind:this={pickDialog}
  title={t('adminApp.officialList.choose.title', { name: picking?.row.name ?? '' })}
  confirmLabel={t('adminApp.officialList.choose.this')}
  confirmDisabled={!pickedCandidate}
  onConfirm={() => {
    if (picking) choose({ [picking.row.index]: { candidateId: pickedCandidate } });
  }}>
  <Picker
    label={t('adminApp.officialList.choose.candidate')}
    options={candidateOptions}
    bind:value={pickedCandidate}
    inputTestId="admin-list-candidate" />
  {#if picking?.row.name}
    <p>{t('adminApp.officialList.choose.createHint')}</p>
    <Button
      type="button"
      class="w-auto"
      text={t('adminApp.officialList.choose.create')}
      onclick={() => {
        if (picking) choose({ [picking.row.index]: 'create' });
        pickDialog?.closeModal();
      }}
      data-testid="admin-list-create" />
  {/if}
</AdminDialog>
