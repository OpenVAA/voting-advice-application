<!--@component

# Nominations panel

A contestant's nominations on the Admin App's contestant page: each one's election, constituency, parent and its status, symbol and confirmation. Editing anything else about a nomination is done acting as the contestant, through the page's Edit nominations link.

- With `mayConfirm`, each row has its symbol in a form posted to `saveNominationSymbol`, and Confirm or Remove confirmation, asked inline beside the row with what voters will see, posted to `setNominationConfirmed`. A row whose parent is still requested offers no confirm: a note says the request is resolved in Pending tasks first, and links there. Confirm all, asked in a dialog, posts every unconfirmed row without a pending request to `confirmAllNominations`.
- Every form carries the version each row was read at, so a write over a newer nomination is refused. After such a refusal (`changed` set) the panel says so, and the page gives it the nominations as they now are.
- Without `mayConfirm` the panel is read-only and says so.

### Properties

- `nominations`: the nominations, or null when they could not be read.
- `entityConfirmed`: whether the contestant is confirmed, which decides what the confirmations say voters will see.
- `mayConfirm`: whether the caller holds `nomination.confirm`.
- `entityType`: the contestant's type; a candidate's parent is a party, an organization's an alliance.
- `contestantName`: the contestant's name, which the confirmations name.
- `pendingTasksHref`: the address of the Pending tasks page.
- `changed`: whether the last write was refused because a nomination had changed.
- `submit`: the enhance callback of every form.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<NominationsPanel {nominations} {entityConfirmed} {mayConfirm} {entityType} {contestantName} {pendingTasksHref} {changed} {submit} />
```
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import type { NominationPanelElement } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { NominationsPanelProps } from './NominationsPanel.type';

  let {
    nominations,
    entityConfirmed,
    mayConfirm,
    entityType,
    contestantName,
    pendingTasksHref,
    changed = false,
    submit,
    ...restProps
  }: NominationsPanelProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();

  const STATUS_KEYS = {
    requested: 'adminApp.contestants.nominations.status.requested',
    placeholder: 'adminApp.contestants.nominations.status.placeholder',
    linked: 'adminApp.contestants.nominations.status.linked',
    none: 'adminApp.contestants.nominations.status.none'
  } as const satisfies Record<NominationPanelElement['parent_status'], TranslationKey>;

  const parentLabel = $derived<TranslationKey>(
    entityType === 'candidate' ? 'adminApp.contestants.columns.party' : 'adminApp.contestants.columns.alliance'
  );

  /** The unconfirmed rows a confirm can be sent for: those without a pending parent request. */
  const confirmable = $derived(
    (nominations ?? []).filter((nomination) => !nomination.confirmed && nomination.parent_status !== 'requested')
  );

  /** The hidden confirm form of each row, by nomination. */
  const confirmForms = $state<Record<string, HTMLFormElement>>({});
  let confirmAllForm = $state<HTMLFormElement | undefined>();
  let confirmAllDialog: ConfirmDialog | undefined = $state();

  /** The parent's name, the name the contestant asked for while it is requested, or an empty text when there is none. */
  function parentName(nomination: NominationPanelElement): string {
    if (nomination.parent) return translate(nomination.parent.name, ctx.locale);
    if (nomination.parent_status !== 'requested') return '';
    const data = nomination.custom_data;
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return '';
    const requested = data.requestedParentOrganization;
    return typeof requested === 'string' ? requested : '';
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
  <h2 id="{uid}-title">{t('adminApp.contestants.nominations.title')}</h2>

  {#if changed}
    <StatusBanner
      mode="alert"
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
      message={t('adminApp.contestants.nominations.empty')}
      data-testid="admin-contestant-nominations-empty" />
  {:else}
    {#if !mayConfirm}
      <p data-testid="admin-contestant-nominations-read-only">{t('adminApp.contestants.nominations.readOnly')}</p>
    {/if}

    <ul class="gap-md flex flex-col">
      {#each nominations as nomination (nomination.id)}
        {@const parent = parentName(nomination)}
        <li
          class="gap-sm border-base-300 p-md flex flex-col rounded-lg border"
          data-testid="admin-contestant-nomination">
          <dl class="gap-x-md gap-y-xs grid grid-cols-[auto_1fr]">
            <dt class="font-bold">{t('adminApp.contestants.nominations.fields.election')}</dt>
            <dd>{translate(nomination.election_name, ctx.locale)}</dd>
            <dt class="font-bold">{t('adminApp.contestants.nominations.fields.constituency')}</dt>
            <dd>{translate(nomination.constituency_name, ctx.locale)}</dd>
            <dt class="font-bold">{t(parentLabel)}</dt>
            <dd>{parent || t('adminApp.contestants.nominations.noParent')}</dd>
            <dt class="font-bold">{t('adminApp.contestants.nominations.fields.status')}</dt>
            <dd data-testid="admin-contestant-nomination-status">{t(STATUS_KEYS[nomination.parent_status])}</dd>
            {#if !mayConfirm}
              <dt class="font-bold">{t('adminApp.contestants.nominations.fields.symbol')}</dt>
              <dd>{nomination.election_symbol ?? t('adminApp.contestants.nominations.noSymbol')}</dd>
            {/if}
            <dt class="font-bold">{t('adminApp.contestants.columns.confirmed')}</dt>
            <dd data-testid="admin-contestant-nomination-confirmed">
              {t(nomination.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}
            </dd>
          </dl>

          {#if mayConfirm}
            <form
              method="POST"
              action="?/saveNominationSymbol"
              use:enhance={submit}
              class="gap-sm flex flex-wrap items-end"
              data-testid="admin-contestant-nomination-symbol">
              <input type="hidden" name="nominationId" value={nomination.id} />
              <input type="hidden" name="version" value={nomination.updated_at} />
              <FormField
                kind="text"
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
                {t('adminApp.contestants.nominations.requestPending')}
                <a class="link" href={pendingTasksHref}>{t('adminApp.contestants.nominations.openPendingTasks')}</a>
              </p>
            {:else}
              <!-- The form holds no button: the confirmation outside it submits it. -->
              <form
                method="POST"
                action="?/setNominationConfirmed"
                use:enhance={submit}
                bind:this={confirmForms[nomination.id]}
                class="hidden">
                <input type="hidden" name="nominationId" value={nomination.id} />
                <input type="hidden" name="version" value={nomination.updated_at} />
                <input type="hidden" name="confirmed" value={nomination.confirmed ? 'false' : 'true'} />
              </form>
              <div class="flex flex-wrap">
                <ButtonWithConfirmation
                  confirmationType="inline"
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
                </ButtonWithConfirmation>
              </div>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>

    {#if mayConfirm && confirmable.length > 0}
      <form
        method="POST"
        action="?/confirmAllNominations"
        use:enhance={submit}
        bind:this={confirmAllForm}
        class="hidden">
        <input
          type="hidden"
          name="nominations"
          value={JSON.stringify(confirmable.map(({ id, updated_at }) => ({ id, version: updated_at })))} />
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
        tone="default"
        title={t('adminApp.contestants.nominations.dialogs.confirmAll.title')}
        confirmLabel={t('adminApp.contestants.nominations.actions.confirmAll')}
        onConfirm={() => confirmAllForm?.requestSubmit()}>
        <p data-testid="admin-contestant-nominations-confirm-all-body">
          {t(
            entityConfirmed
              ? 'adminApp.contestants.nominations.dialogs.confirmAll.bodyVisible'
              : 'adminApp.contestants.nominations.dialogs.confirmAll.bodyHidden',
            { contestant: contestantName, count: confirmable.length }
          )}
        </p>
      </ConfirmDialog>
    {/if}
  {/if}
</section>
