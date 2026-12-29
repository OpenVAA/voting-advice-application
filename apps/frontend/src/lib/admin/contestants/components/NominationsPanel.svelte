<!--@component

# Nominations panel

The nominations of an entity on its page in the Admin App: each one's election, constituency, parent and its status, symbol and confirmation.

- With `choices`, a nomination is added, edited and removed in a dialog. One that others are listed under cannot be removed, and the dialog says so.

- With `mayConfirm` and `rowForms`, each row of a contestant's panel has its symbol in a form, and Confirm or Remove confirmation, asked inline beside the row with what voters will see. A row whose parent is still requested offers no confirm: a note says the request is resolved in Pending tasks first, and links to the queue narrowed to that request. Confirm all, asked in a dialog, confirms every unconfirmed row without a pending request.
- A nomination is confirmed only under a confirmed parent: where the parent is not, the confirmation says that it is confirmed too, and does so. Removing a confirmation says how many nominations under it lose theirs.
- Without `mayConfirm`, a confirmed nomination with confirmed ones under it is not edited, and says why.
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
- `rowForms`: the forms on each row, which only a contestant's page has: `send`, which gives each form its Command and the page the outcome; `pendingTasksHref`, the address of the Pending tasks queue narrowed to a nomination's requested parent, by nomination; and `changed`, whether the last write was refused because a nomination had changed. Without it, a nomination is confirmed and given its symbol in the dialog alone.
- `onSaved`: called with a sentence that says so after a nomination was added, edited or removed and the page's data read again.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<NominationsPanel {nominations} {entityConfirmed} {mayConfirm} {entityId} {entityType} {contestantName} {choices} rowForms={{ send, pendingTasksHref, changed }} {onSaved} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { parentName } from '#lib/admin/contestants/nominationParent.ts';
  import { NominationDialog } from '#lib/admin/nominations/components/index.ts';
  import { nominationRefusalKey, PARENT_LABELS } from '#lib/admin/nominations/labels.ts';
  import { refusalReason } from '#lib/admin/utils/actionRefusal.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { refreshAll } from '$app/navigation';
  import type { NominationPanelElement } from '@openvaa/app-shared';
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

  /** What a write of a row's form answers once it has landed. */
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

  /** The row forms with the contestant's type, by which their words are chosen, or null when the rows have none. */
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

  /** The hidden confirm form of each row, by nomination. */
  const confirmForms = $state<Record<string, HTMLFormElement>>({});
  let confirmAllForm = $state<HTMLFormElement | undefined>();
  let confirmAllDialog: ConfirmDialog | undefined = $state();
  let nominationDialog: NominationDialog | undefined = $state();
  let removeDialog: ConfirmDialog | undefined = $state();
  /** The nomination Remove asks about. */
  let removing = $state.raw<NominationPanelElement | undefined>();

  async function askToRemove(nomination: NominationPanelElement): Promise<void> {
    removing = nomination;
    await tick();
    removeDialog?.openModal();
  }

  async function remove(): Promise<string | void> {
    const result = await commands.deleteNomination(versionOf(removing!));
    if (result.type !== 'success') {
      const reason = refusalReason(result);
      if (reason === 'changed') await refreshAll();
      return t(nominationRefusalKey(reason));
    }
    // The button that opened the dialog goes with its row.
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
  {:else if nominations.length === 0}
    <EmptyState
      message={t(
        entityType === 'alliance' || entityType === 'faction'
          ? 'adminApp.nominations.empty'
          : 'adminApp.contestants.nominations.empty'
      )}
      data-testid="admin-contestant-nominations-empty" />
  {:else}
    {#if !mayConfirm && !choices}
      <p data-testid="admin-contestant-nominations-read-only">{t('adminApp.contestants.nominations.readOnly')}</p>
    {/if}

    <ul class="gap-md flex flex-col">
      {#each nominations as nomination (nomination.id)}
        {@const parent = parentName(nomination, ctx.locale)}
        <li
          class="gap-sm border-base-300 p-md flex flex-col rounded-lg border"
          data-testid="admin-contestant-nomination">
          {#key nomination.updated_at}
            <dl class="gap-x-md gap-y-xs grid grid-cols-[auto_1fr]">
              <dt class="font-bold">{t('adminApp.contestants.nominations.fields.election')}</dt>
              <dd id="{uid}-election-{nomination.id}">{translate(nomination.election_name, ctx.locale)}</dd>
              <dt class="font-bold">{t('adminApp.contestants.nominations.fields.constituency')}</dt>
              <dd id="{uid}-constituency-{nomination.id}">{translate(nomination.constituency_name, ctx.locale)}</dd>
              {#if (nomination.election_round ?? 1) > 1}
                <dt class="font-bold">{t('adminApp.nominations.round')}</dt>
                <dd data-testid="admin-nomination-row-round">{nomination.election_round}</dd>
              {/if}
              {#if entityType !== 'alliance'}
                <dt class="font-bold">{t(PARENT_LABELS[entityType])}</dt>
                <dd>{parent || t('adminApp.contestants.nominations.noParent')}</dd>
                <dt class="font-bold">{t('adminApp.contestants.nominations.fields.status')}</dt>
                <dd data-testid="admin-contestant-nomination-status">{t(STATUS_KEYS[nomination.parent_status])}</dd>
              {/if}
              {#if !quickForms}
                <dt class="font-bold">{t('adminApp.contestants.nominations.fields.symbol')}</dt>
                <dd>{nomination.election_symbol ?? t('adminApp.contestants.nominations.noSymbol')}</dd>
              {/if}
              <dt class="font-bold">{t('adminApp.contestants.columns.confirmed')}</dt>
              <dd data-testid="admin-contestant-nomination-confirmed">
                {t(nomination.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}
              </dd>
            </dl>

            {#if quickForms}
              <form
                method="POST"
                use:commandForm={quickForms.send(
                  'saveSymbol',
                  (fields) =>
                    commands.saveNominationSymbol({ ...versionOf(nomination), symbol: String(fields.get('symbol')) }),
                  (answer) => announcementOf(answer, 'adminApp.contestants.nominations.notices.symbolSaved')
                )}
                class="gap-sm flex flex-wrap items-end"
                data-testid="admin-contestant-nomination-symbol">
                <FormField
                  type="text"
                  id="{uid}-symbol-{nomination.id}"
                  label={t('adminApp.contestants.nominations.fields.symbol')}
                  name="symbol"
                  maxlength={50}
                  value={nomination.election_symbol ?? ''}
                  data-testid="admin-contestant-nomination-symbol-input" />
                <Button
                  type="submit"
                  text={t('adminApp.contestants.nominations.actions.saveSymbol')}
                  class="w-auto"
                  data-testid="admin-contestant-nomination-symbol-save" />
              </form>

              {#if nomination.parent_status === 'requested' && !nomination.confirmed}
                <p data-testid="admin-contestant-nomination-requested">
                  {t(`adminApp.contestants.nominations.requestPending.${quickForms.type}`)}
                  <a class="link" href={quickForms.pendingTasksHref(nomination)}
                    >{t('adminApp.contestants.nominations.openPendingTasks')}</a>
                </p>
              {:else}
                <!-- The form holds no button: the confirmation outside it submits it. -->
                <form
                  method="POST"
                  use:commandForm={quickForms.send(
                    nomination.confirmed ? 'unconfirmNomination' : 'confirmNomination',
                    () =>
                      commands.confirmNominations({
                        nominations: [versionOf(nomination)],
                        confirmed: !nomination.confirmed,
                        withParents: nomination.parent_confirmed === false
                      }),
                    (answer) =>
                      announcementOf(
                        answer,
                        nomination.confirmed
                          ? 'adminApp.contestants.nominations.notices.nominationUnconfirmed'
                          : 'adminApp.contestants.nominations.notices.nominationConfirmed'
                      )
                  )}
                  bind:this={confirmForms[nomination.id]}
                  class="hidden">
                </form>
                <div class="flex flex-wrap">
                  <ButtonWithConfirmation
                    text={t(
                      nomination.confirmed
                        ? 'adminApp.contestants.nominations.actions.unconfirm'
                        : 'adminApp.contestants.nominations.actions.confirm'
                    )}
                    modalTitle={t(
                      nomination.confirmed
                        ? 'adminApp.contestants.nominations.dialogs.unconfirm.title'
                        : 'adminApp.contestants.nominations.dialogs.confirm.title'
                    )}
                    confirmLabel={t(
                      nomination.confirmed
                        ? 'adminApp.contestants.nominations.actions.unconfirm'
                        : 'adminApp.contestants.nominations.actions.confirm'
                    )}
                    onConfirm={() => confirmForms[nomination.id]?.requestSubmit()}
                    data-testid="admin-contestant-nomination-confirm">
                    <p>
                      {t(
                        nomination.confirmed
                          ? 'adminApp.contestants.nominations.dialogs.unconfirm.body'
                          : entityConfirmed
                            ? 'adminApp.contestants.nominations.dialogs.confirm.bodyVisible'
                            : 'adminApp.contestants.nominations.dialogs.confirm.bodyHidden',
                        placeParams(nomination)
                      )}
                    </p>
                    {#if !nomination.confirmed && nomination.parent_confirmed === false}
                      <p data-testid="admin-contestant-nomination-also-confirms">
                        {t('adminApp.contestants.nominations.dialogs.confirm.alsoConfirms', { parent })}
                      </p>
                    {:else if nomination.confirmed && nomination.confirmed_under > 0}
                      <p data-testid="admin-contestant-nomination-also-unconfirms">
                        {t('adminApp.nominations.alsoUnconfirms', { count: nomination.confirmed_under })}
                      </p>
                    {/if}
                  </ButtonWithConfirmation>
                </div>
              {/if}
            {/if}
          {/key}
          {#if choices && !mayConfirm && nomination.confirmed && nomination.confirmed_under > 0}
            <p data-testid="admin-nomination-confirmed-under">{t('adminApp.nominations.refusals.confirmedUnder')}</p>
          {:else if choices}
            <div class="gap-sm flex flex-wrap">
              <Button
                type="button"
                id="{uid}-edit-{nomination.id}"
                aria-labelledby="{uid}-edit-{nomination.id} {uid}-election-{nomination.id} {uid}-constituency-{nomination.id}"
                text={t('adminApp.nominations.edit')}
                class="w-auto"
                onclick={() => nominationDialog?.open(nomination)}
                data-testid="admin-nomination-edit" />
              <Button
                type="button"
                id="{uid}-remove-{nomination.id}"
                aria-labelledby="{uid}-remove-{nomination.id} {uid}-election-{nomination.id} {uid}-constituency-{nomination.id}"
                text={t('adminApp.nominations.remove')}
                color="warning"
                class="w-auto"
                onclick={() => askToRemove(nomination)}
                data-testid="admin-nomination-remove" />
            </div>
          {/if}
        </li>
      {/each}
    </ul>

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
          class="w-auto"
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
        class="w-auto"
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
      {#if removing}
        <p>{t('adminApp.nominations.removeBody', placeParams(removing))}</p>
        {#if removing.listed_under > 0}
          <p data-testid="admin-nomination-listed">
            {t('adminApp.nominations.listed', { count: removing.listed_under })}
          </p>
        {/if}
      {/if}
    </ConfirmDialog>
  {/if}
</section>
