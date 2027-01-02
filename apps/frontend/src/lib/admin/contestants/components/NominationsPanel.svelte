<!--@component

# Nominations panel

The nominations of an entity on its page in the Admin App as an `AdminTable`: each one's election, constituency, round where one has a later round, parent and its status, symbol and confirmation. What can be done to a nomination is in its row's menu.

- With `choices`, a nomination is added, edited and removed in a dialog. One that others are listed under cannot be removed, and the dialog says so.
- With `mayConfirm` and `rowForms`, the menu of each row of a contestant's panel gives the nomination its symbol and confirms it or removes its confirmation, each in a dialog, that of a confirmation saying what voters will see. A row whose parent is still requested offers no confirm: a note beside the parent's status says the request is resolved in Pending tasks first, and links to the queue narrowed to that request. Confirm all, asked in a dialog, confirms every unconfirmed row without a pending request.
- A nomination is confirmed only under a confirmed parent: where the parent is not, the confirmation says that it is confirmed too, and does so. Removing a confirmation says how many nominations under it lose theirs.
- Without `mayConfirm`, a confirmed nomination with confirmed ones under it is not edited or removed: the two actions are disabled and say why.
- Every write names the version each row was read at, so a write over a newer nomination is refused. After such a refusal (`rowForms.changed` set) the panel says so in visible text, the page's status line being what announces it, and the page gives it the nominations as they now are.
- Without `mayConfirm` the panel is read-only and says so.

### Properties

- `nominations`: the nominations, or null when they could not be read.
- `entityConfirmed`: whether the contestant is confirmed, which decides what the confirmations say voters will see.
- `mayConfirm`: whether the caller holds `nomination.confirm`.
- `entityId`: the entity.
- `entityType`: the entity's type; a candidate's parent is a party, an organization's an alliance, and an alliance has none.
- `contestantName`: the entity's name, which the confirmations name.
- `choices`: what a nomination can be made of, for a caller who may add, edit and remove them.
- `rowForms`: what the symbol and the confirmation of a row are written with, which only a contestant's page has: `send`, which gives each form its Command and the page the outcome; `pendingTasksHref`, the address of the Pending tasks queue narrowed to a nomination's requested parent, by nomination; and `changed`, whether the last write was refused because a nomination had changed. Without it, a nomination is confirmed and given its symbol in the dialog alone.
- `onSaved`: called with a sentence that says so after a nomination was added, edited or removed and the page's data read again.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<NominationsPanel {nominations} {entityConfirmed} {mayConfirm} {entityId} {entityType} {contestantName} {choices} rowForms={{ send, pendingTasksHref, changed }} {onSaved} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { IconText } from '#lib/admin/components/iconText/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { parentName } from '#lib/admin/contestants/nominationParent.ts';
  import { NominationDialog } from '#lib/admin/nominations/components/index.ts';
  import { nominationRefusalKey, PARENT_LABELS } from '#lib/admin/nominations/labels.ts';
  import { refusalReason } from '#lib/admin/utils/actionRefusal.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { refreshAll } from '$app/navigation';
  import type { NominationPanelElement } from '@openvaa/app-shared';
  import type { ActionItem } from '#lib/admin/components/actionMenu/index.ts';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ContestantAnnouncement } from '../contestantWrite.type';
  import type { NominationsPanelProps } from './NominationsPanel.type';

  let {
    nominations,
    entityConfirmed,
    mayConfirm,
    entityId,
    entityType,
    contestantName,
    choices,
    rowForms,
    onSaved,
    ...restProps
  }: NominationsPanelProps = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;

  /** What a write of a row's symbol or confirmation answers once it has landed. */
  type WriteAnswer = Extract<
    Awaited<ReturnType<AdminCommands['confirmNominations'] | AdminCommands['saveNominationSymbol']>>,
    { type: 'success' }
  >['data'];

  const uid = $props.id();

  const STATUS_KEYS = {
    requested: 'adminApp.contestants.nominations.status.requested',
    provisional: 'adminApp.contestants.nominations.status.provisional',
    linked: 'adminApp.contestants.nominations.status.linked',
    none: 'adminApp.contestants.nominations.status.none'
  } as const satisfies Record<NominationPanelElement['parent_status'], TranslationKey>;

  /** `rowForms` with the contestant's type, by which its words are chosen, or null when the rows' symbol and confirmation are not written here. */
  const quickForms = $derived(
    mayConfirm && rowForms && (entityType === 'candidate' || entityType === 'organization')
      ? { ...rowForms, type: entityType }
      : null
  );

  /** The unconfirmed rows a confirm can be sent for: those without a pending parent request. */
  const confirmable = $derived(
    (nominations ?? []).filter((nomination) => !nomination.confirmed && nomination.parent_status !== 'requested')
  );

  /** Whether Confirm all confirms the parents of some rows too. */
  const confirmsParents = $derived(confirmable.some(({ parent_confirmed }) => parent_confirmed === false));

  /** The nomination whose action was chosen last, a new object for each choice. */
  let chosen = $state.raw<NominationPanelElement | undefined>();
  let confirmForm = $state<HTMLFormElement | undefined>();
  let confirmDialog: ConfirmDialog | undefined = $state();
  let symbolForm = $state<HTMLFormElement | undefined>();
  let symbolDialog: AdminDialog | undefined = $state();
  let confirmAllForm = $state<HTMLFormElement | undefined>();
  let confirmAllDialog: ConfirmDialog | undefined = $state();
  let nominationDialog: NominationDialog | undefined = $state();
  let removeDialog: ConfirmDialog | undefined = $state();

  /** Whether a nomination is of a later round than the first, and the rounds are so told apart. */
  const hasRounds = $derived((nominations ?? []).some(({ election_round }) => (election_round ?? 1) > 1));

  const columns = $derived.by(() => {
    const columns: Array<AdminColumn<NominationPanelElement> | false> = [
      {
        id: 'election',
        header: t('adminApp.contestants.nominations.fields.election'),
        cell: electionCell,
        rowHeader: true
      },
      {
        id: 'constituency',
        header: t('adminApp.contestants.nominations.fields.constituency'),
        cell: constituencyCell
      },
      hasRounds && {
        id: 'round',
        header: t('adminApp.nominations.round'),
        cell: roundCell,
        numeric: true,
        cellTestId: 'admin-nomination-row-round'
      },
      entityType !== 'alliance' && {
        id: 'parent',
        header: t(PARENT_LABELS[entityType]),
        cell: parentCell,
        hideBelow: 'sm'
      },
      entityType !== 'alliance' && {
        id: 'status',
        header: t('adminApp.contestants.nominations.fields.status'),
        cell: statusCell
      },
      {
        id: 'symbol',
        header: t('adminApp.contestants.nominations.fields.symbol'),
        cell: symbolCell,
        hideBelow: 'sm',
        cellTestId: 'admin-contestant-nomination-symbol-value'
      },
      {
        id: 'confirmed',
        header: t('adminApp.contestants.columns.confirmed'),
        cell: confirmedCell,
        cellTestId: 'admin-contestant-nomination-confirmed'
      }
    ];
    return columns.filter((column) => column !== false);
  });

  /** The election, the constituency and, where they are shown, the round, by which a row's menu is named. */
  function nameOf(nomination: NominationPanelElement): string {
    const { election, constituency } = placeParams(nomination);
    const place = `${election}, ${constituency}`;
    return hasRounds ? `${place}, ${t('adminApp.nominations.round')} ${nomination.election_round ?? 1}` : place;
  }

  /** Open a dialog about a nomination, once it says so. */
  async function ask(
    nomination: NominationPanelElement,
    dialog: () => { openModal: () => void } | undefined
  ): Promise<void> {
    chosen = { ...nomination };
    await tick();
    dialog()?.openModal();
  }

  function actionsOf(nomination: NominationPanelElement): Array<ActionItem> {
    const { confirmed, confirmed_under, parent_status } = nomination;
    const items: Array<ActionItem> = [];
    const locked = {
      disabled: !mayConfirm && confirmed && confirmed_under > 0,
      disabledReason: t('adminApp.nominations.refusals.confirmedUnder')
    };
    if (choices)
      items.push({
        label: t('adminApp.nominations.edit'),
        icon: 'create',
        onSelect: () => nominationDialog?.open(nomination),
        testId: 'admin-nomination-edit',
        ...locked
      });
    if (quickForms) {
      items.push({
        label: t('adminApp.contestants.nominations.actions.editSymbol'),
        icon: 'text',
        onSelect: () => ask(nomination, () => symbolDialog),
        testId: 'admin-contestant-nomination-symbol-open'
      });
      if (confirmed || parent_status !== 'requested')
        items.push({
          label: t(`adminApp.contestants.nominations.actions.${confirmed ? 'unconfirm' : 'confirm'}`),
          icon: confirmed ? 'uncheckAll' : 'check',
          onSelect: () => ask(nomination, () => confirmDialog),
          testId: 'admin-contestant-nomination-confirm'
        });
    }
    if (choices)
      items.push({
        label: t('adminApp.nominations.remove'),
        icon: 'trash',
        danger: true,
        separated: true,
        onSelect: () => ask(nomination, () => removeDialog),
        testId: 'admin-nomination-remove',
        ...locked
      });
    return items;
  }

  /** The form that confirms a nomination, with its parent where that is not confirmed, or removes its confirmation. */
  function confirmOptions(nomination: NominationPanelElement) {
    const { confirmed, parent_confirmed } = nomination;
    return rowForms!.send(
      confirmed ? 'unconfirmNomination' : 'confirmNomination',
      () =>
        commands.confirmNominations({
          nominations: [versionOf(nomination)],
          confirmed: !confirmed,
          withParents: parent_confirmed === false
        }),
      (answer) =>
        announcementOf(
          answer,
          confirmed
            ? 'adminApp.contestants.nominations.notices.nominationUnconfirmed'
            : 'adminApp.contestants.nominations.notices.nominationConfirmed'
        )
    );
  }

  /** The form that gives a nomination its symbol. */
  function symbolOptions(nomination: NominationPanelElement) {
    return rowForms!.send(
      'saveSymbol',
      (fields) => commands.saveNominationSymbol({ ...versionOf(nomination), symbol: String(fields.get('symbol')) }),
      (answer) => announcementOf(answer, 'adminApp.contestants.nominations.notices.symbolSaved')
    );
  }

  async function remove(): Promise<string | void> {
    const result = await commands.deleteNomination(versionOf(chosen!));
    if (result.type !== 'success') {
      const reason = refusalReason(result);
      if (reason === 'changed') await refreshAll();
      return t(nominationRefusalKey(reason));
    }
    // The menu that opened the dialog goes with its row.
    removeDialog?.closeModal();
    await refreshAll();
    document.getElementById(`${uid}-title`)?.focus();
    onSaved?.(t('adminApp.nominations.removed'));
  }

  /** What is said of nominations that were written, all of them or only some. */
  function announcementOf(answer: WriteAnswer, key: TranslationKey): ContestantAnnouncement {
    return answer.type === 'partial'
      ? {
          key: 'adminApp.contestants.nominations.partial',
          params: { done: String(answer.done), total: String(answer.total) },
          error: true
        }
      : { key };
  }

  /** A nomination as the Commands name it. */
  function versionOf({ id, updated_at }: NominationPanelElement): { id: string; version: string } {
    return { id, version: updated_at };
  }

  /** The election and the constituency, as the confirmations name them. */
  function placeParams(nomination: NominationPanelElement): Record<string, string> {
    return {
      contestant: contestantName,
      election: translate(nomination.election_name, ctx.locale),
      constituency: translate(nomination.constituency_name, ctx.locale)
    };
  }
</script>

{#snippet electionCell({ election_name }: NominationPanelElement)}{translate(election_name, ctx.locale)}{/snippet}

{#snippet constituencyCell({ constituency_name }: NominationPanelElement)}
  {translate(constituency_name, ctx.locale)}
{/snippet}

{#snippet roundCell({ election_round }: NominationPanelElement)}{election_round ?? 1}{/snippet}

{#snippet parentCell(nomination: NominationPanelElement)}
  {parentName(nomination, ctx.locale) || t('adminApp.contestants.nominations.noParent')}
{/snippet}

{#snippet statusCell(nomination: NominationPanelElement)}
  <span data-testid="admin-contestant-nomination-status">{t(STATUS_KEYS[nomination.parent_status])}</span>
  {#if quickForms && nomination.parent_status === 'requested' && !nomination.confirmed}
    <span class="small-info block" data-testid="admin-contestant-nomination-requested">
      {t(`adminApp.contestants.nominations.requestPending.${quickForms.type}`)}
      <a class="link" href={quickForms.pendingTasksHref(nomination)}
        >{t('adminApp.contestants.nominations.openPendingTasks')}</a>
    </span>
  {/if}
{/snippet}

{#snippet symbolCell({ election_symbol }: NominationPanelElement)}
  {election_symbol ?? t('adminApp.contestants.nominations.noSymbol')}
{/snippet}

{#snippet confirmedCell({ confirmed }: NominationPanelElement)}
  <IconText
    icon={confirmed ? 'check' : 'warning'}
    text={t(confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}
    tone={confirmed ? 'success' : 'warning'} />
{/snippet}

<section
  aria-labelledby="{uid}-title"
  {...concatClass(restProps, 'gap-md flex flex-col')}
  data-testid="admin-contestant-nominations">
  <h2 id="{uid}-title" tabindex="-1">{t('adminApp.contestants.nominations.title')}</h2>

  {#if rowForms?.changed}
    <StatusBanner
      mode="static"
      tone="warning"
      message={t('adminApp.contestants.nominations.changed')}
      data-testid="admin-contestant-nominations-changed" />
  {/if}

  {#if nominations === null}
    <StatusBanner
      mode="alert"
      tone="error"
      message={t('adminApp.contestants.nominations.loadFailed')}
      data-testid="admin-contestant-nominations-load-failed" />
  {:else}
    {#if nominations.length > 0 && !mayConfirm && !choices}
      <p data-testid="admin-contestant-nominations-read-only">{t('adminApp.contestants.nominations.readOnly')}</p>
    {/if}

    <AdminTable
      rows={nominations}
      rowId={({ id }) => id}
      rowName={nameOf}
      {columns}
      actions={actionsOf}
      caption={t('adminApp.contestants.nominations.title')}
      regionLabel={t('adminApp.contestants.nominations.title')}
      columnsKey="admin-contestant-nominations"
      tableTestId="admin-contestant-nominations-table"
      rowTestId="admin-contestant-nomination">
      {#snippet empty()}
        <EmptyState
          message={t(
            entityType === 'alliance' || entityType === 'faction'
              ? 'adminApp.nominations.empty'
              : 'adminApp.contestants.nominations.empty'
          )}
          data-testid="admin-contestant-nominations-empty" />
      {/snippet}
    </AdminTable>

    {#if quickForms}
      {#if chosen}
        <!-- The form holds no button: the confirmation outside it submits it. -->
        <form method="POST" use:commandForm={confirmOptions(chosen)} bind:this={confirmForm} class="hidden"></form>
      {/if}
      <!-- bind: keep — confirmDialog is a $state single ref; read in the row action's handler -->
      <ConfirmDialog
        bind:this={confirmDialog}
        title={t(`adminApp.contestants.nominations.dialogs.${chosen?.confirmed ? 'unconfirm' : 'confirm'}.title`)}
        confirmLabel={t(`adminApp.contestants.nominations.actions.${chosen?.confirmed ? 'unconfirm' : 'confirm'}`)}
        onConfirm={() => confirmForm?.requestSubmit()}
        confirmTestId="admin-contestant-nomination-confirm-confirm"
        data-testid="admin-contestant-nomination-confirm-prompt">
        {#if chosen}
          <p>
            {t(
              chosen.confirmed
                ? 'adminApp.contestants.nominations.dialogs.unconfirm.body'
                : entityConfirmed
                  ? 'adminApp.contestants.nominations.dialogs.confirm.bodyVisible'
                  : 'adminApp.contestants.nominations.dialogs.confirm.bodyHidden',
              placeParams(chosen)
            )}
          </p>
          {#if !chosen.confirmed && chosen.parent_confirmed === false}
            <p data-testid="admin-contestant-nomination-also-confirms">
              {t('adminApp.contestants.nominations.dialogs.confirm.alsoConfirms', {
                parent: parentName(chosen, ctx.locale)
              })}
            </p>
          {:else if chosen.confirmed && chosen.confirmed_under > 0}
            <p data-testid="admin-contestant-nomination-also-unconfirms">
              {t('adminApp.nominations.alsoUnconfirms', { count: chosen.confirmed_under })}
            </p>
          {/if}
        {/if}
      </ConfirmDialog>

      <!-- bind: keep — symbolDialog is a $state single ref; read in the row action's handler. Sending the form closes the dialog, also when Enter sends it. -->
      <AdminDialog
        bind:this={symbolDialog}
        title={t('adminApp.contestants.nominations.actions.editSymbol')}
        confirmLabel={t('adminApp.contestants.nominations.actions.saveSymbol')}
        onConfirm={() => {
          symbolForm?.requestSubmit();
          return false;
        }}
        confirmTestId="admin-contestant-nomination-symbol-save"
        data-testid="admin-contestant-nomination-symbol-dialog">
        {#key chosen}
          {#if chosen}
            <p>{nameOf(chosen)}</p>
            <form
              method="POST"
              use:commandForm={symbolOptions(chosen)}
              onsubmit={() => symbolDialog?.closeModal()}
              bind:this={symbolForm}
              data-testid="admin-contestant-nomination-symbol">
              <FormField
                type="text"
                id="{uid}-symbol"
                label={t('adminApp.contestants.nominations.fields.symbol')}
                name="symbol"
                maxlength={50}
                value={chosen.election_symbol ?? ''}
                data-testid="admin-contestant-nomination-symbol-input" />
            </form>
          {/if}
        {/key}
      </AdminDialog>
    {/if}

    {#if quickForms && confirmable.length > 0}
      <form
        method="POST"
        use:commandForm={quickForms.send(
          'confirmAllNominations',
          () =>
            commands.confirmNominations({
              nominations: confirmable.map(versionOf),
              confirmed: true,
              withParents: confirmsParents
            }),
          (answer) => announcementOf(answer, 'adminApp.contestants.nominations.notices.nominationsConfirmed')
        )}
        bind:this={confirmAllForm}
        class="hidden">
      </form>
      <div class="flex flex-wrap">
        <Button
          type="button"
          text={t('adminApp.contestants.nominations.actions.confirmAll')}
          onclick={() => confirmAllDialog?.openModal()}
          data-testid="admin-contestant-nominations-confirm-all" />
      </div>
      <!-- bind: keep — confirmAllDialog is a $state single ref; read in the trigger's handler -->
      <ConfirmDialog
        bind:this={confirmAllDialog}
        title={t('adminApp.contestants.nominations.dialogs.confirmAll.title')}
        confirmLabel={t('adminApp.contestants.nominations.actions.confirmAll')}
        onConfirm={() => confirmAllForm?.requestSubmit()}>
        <p data-testid="admin-contestant-nominations-confirm-all-body">
          {t(
            entityConfirmed
              ? `adminApp.contestants.nominations.dialogs.confirmAll.bodyVisible.${quickForms.type}`
              : `adminApp.contestants.nominations.dialogs.confirmAll.bodyHidden.${quickForms.type}`,
            { contestant: contestantName, count: confirmable.length }
          )}
        </p>
        {#if confirmsParents}
          <p data-testid="admin-contestant-nominations-confirm-all-parents">
            {t('adminApp.contestants.nominations.dialogs.confirmAll.alsoConfirms')}
          </p>
        {/if}
      </ConfirmDialog>
    {/if}
  {/if}

  {#if choices}
    <div class="flex flex-wrap">
      <Button
        type="button"
        text={t('adminApp.nominations.add')}
        icon="create"
        onclick={() => nominationDialog?.open()}
        data-testid="admin-nomination-add" />
    </div>
    <!-- bind: keep — nominationDialog is a $state single ref; read in the triggers' handlers -->
    <NominationDialog
      bind:this={nominationDialog}
      {choices}
      entity={{ type: entityType, id: entityId }}
      {mayConfirm}
      onSaved={(message) => onSaved?.(message)} />
    <!-- bind: keep — removeDialog is a $state single ref; read in the triggers' handlers -->
    <ConfirmDialog
      bind:this={removeDialog}
      title={t('adminApp.nominations.removeTitle')}
      confirmLabel={t('adminApp.nominations.remove')}
      destructive
      onConfirm={remove}
      data-testid="admin-nomination-remove-dialog">
      {#if chosen}
        <p>{t('adminApp.nominations.removeBody', placeParams(chosen))}</p>
        {#if chosen.listed_under > 0}
          <p data-testid="admin-nomination-listed">
            {t('adminApp.nominations.listed', { count: chosen.listed_under })}
          </p>
        {/if}
      {/if}
    </ConfirmDialog>
  {/if}
</section>
