<!--@component

# Admin contestant page

One candidate or party, where an admin resolves a support case. Open in Contestant App, beside the title, is a link to the entity's home in the Contestant App, where the admin acts as the entity in the same tab; Edit nominations beside it opens the entity's nominations there.

- **Details**: the names, edited per locale for a localized name; the portrait; and whether the contestant is confirmed, set and cleared behind a dialog that says what voters will see. Every write carries the version the page was loaded with, and one over a newer row is refused: the page then says so and reloads, so every form shows the current row and carries its version.
- **Nominations**: each nomination with its parent's status, symbol and confirmation. A holder of `nomination.confirm` saves a symbol, confirms or unconfirms one nomination, or confirms all that can be; a project editor sees them read-only. A write over a newer nomination is refused, and the panel says so and shows the nominations as they now are.
- **Accounts**: each account with its support summary and its controls: reveal the identifier, change the address, send or copy a sign-in link, remove access. After access is removed, focus moves to the new-invitation address.
- **Invitations**: each invitation with its state; reissue, change the address of an unclaimed one, send or copy its link, or invite a new address.
- **History**: the administrator actions recorded on the contestant, with the acting admin's address.

Every form is enhanced: its result is announced in the page's status line, and a write that landed reloads the page's data.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import {
    AccountSummary,
    ContestantHistory,
    EntityFieldsForm,
    InvitationList,
    NominationsPanel
  } from '#lib/admin/contestants/components/index.ts';
  import { refusalKey } from '#lib/admin/contestants/labels.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { applyAction, enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  const uid = $props.id();
  const inviteInputId = `${uid}-invite`;

  const NOTICE_KEYS = {
    detached: 'adminApp.contestants.notices.detached',
    invitationCreated: 'adminApp.contestants.notices.invitationCreated',
    invitationReplaced: 'adminApp.contestants.notices.invitationReplaced',
    addressChanged: 'adminApp.contestants.notices.addressChanged',
    addressChangedNoticeFailed: 'adminApp.contestants.notices.addressChangedNoticeFailed',
    addressChangedAuditFailed: 'adminApp.contestants.notices.addressChangedAuditFailed',
    linkSent: 'adminApp.contestants.notices.linkSent',
    nominationConfirmed: 'adminApp.contestants.nominations.notices.nominationConfirmed',
    nominationUnconfirmed: 'adminApp.contestants.nominations.notices.nominationUnconfirmed',
    symbolSaved: 'adminApp.contestants.nominations.notices.symbolSaved',
    nominationsConfirmed: 'adminApp.contestants.nominations.notices.nominationsConfirmed'
  } as const satisfies Record<string, TranslationKey>;

  const contestant = $derived(data.contestant);
  const contestantName = $derived.by(() => {
    if (!contestant) return '';
    const { entity } = contestant;
    return entity.entityType === 'candidate'
      ? `${entity.firstName} ${entity.lastName}`
      : translate(entity.name, ctx.locale);
  });

  /** The latest result, as the status line announces it. */
  let status = $state<{ text: string; error: boolean } | null>(null);
  /** The full identifiers revealed, by account. */
  let revealed = $state<Record<string, string | null>>({});
  /** Whether the last fields save was refused because the entity had changed. */
  let fieldsChanged = $state(false);
  /** Whether the last nomination write was refused because a nomination had changed. */
  let nominationsChanged = $state(false);

  /** The actions of the nominations panel. */
  const NOMINATION_ACTIONS: ReadonlySet<string> = new Set([
    'setNominationConfirmed',
    'saveNominationSymbol',
    'confirmAllNominations'
  ]);

  /** The versions the nominations were read at, so the panel is drawn afresh whenever one of them changes. */
  const nominationVersions = $derived(
    (data.nominations ?? []).map(({ id, updated_at }) => `${id}@${updated_at}`).join()
  );

  let confirmForm = $state<HTMLFormElement | undefined>();
  let confirmDialog: ConfirmDialog | undefined = $state();

  function announce(key: TranslationKey, error = false, params?: Record<string, string>): void {
    status = { text: t(key, params), error };
  }

  /** The enhance callback of every form on the page. */
  function submit({ action }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    status = null;
    const name = action.search.replace(/^\?\//, '');
    return async ({ result, update }) => {
      if (result.type === 'redirect' || result.type === 'error') {
        if (result.type === 'redirect') return applyAction(result);
        announce('adminApp.contestants.refusals.failure', true);
        return;
      }
      const body = result.data;
      if (result.type === 'success') {
        if (NOMINATION_ACTIONS.has(name)) nominationsChanged = false;
        if (body?.type === 'saved') {
          fieldsChanged = false;
          announce('adminApp.contestants.notices.saved');
        } else if (body?.type === 'revealed' && typeof body.userId === 'string') {
          revealed[body.userId] = typeof body.value === 'string' ? body.value : null;
        } else if (body?.type === 'done') {
          const notice =
            typeof body.notice === 'string' && Object.hasOwn(NOTICE_KEYS, body.notice) ? body.notice : null;
          if (notice) announce(NOTICE_KEYS[notice as keyof typeof NOTICE_KEYS]);
          if (typeof body.code === 'string')
            announce('adminApp.contestants.notices.codeShown', false, { code: body.code });
        } else if (body?.type === 'partial' && Array.isArray(body.results)) {
          const results: Array<{ outcome?: unknown }> = body.results;
          announce('adminApp.contestants.nominations.partial', true, {
            done: String(results.filter(({ outcome }) => outcome === 'done').length),
            total: String(results.length)
          });
        }
        await update({ reset: name !== 'saveFields' && name !== 'saveNominationSymbol' });
        if (body?.type === 'done' && body.notice === 'detached') document.getElementById(inviteInputId)?.focus();
        return;
      }
      // A refusal over a newer row reloads the page's data and is announced only then, so by the time the refusal is shown every form shows the current row and carries its version. Any other failure leaves the forms and the data as they are.
      if (body?.type === 'changed') {
        try {
          await invalidateAll();
        } finally {
          fieldsChanged = name === 'saveFields';
          nominationsChanged = NOMINATION_ACTIONS.has(name);
          announce(
            nominationsChanged ? 'adminApp.contestants.nominations.changed' : 'adminApp.contestants.changed',
            true
          );
        }
      } else if (body?.type === 'nominationRefused') {
        announce('adminApp.contestants.nominations.refused', true);
      } else if (body?.type === 'refused') {
        announce(refusalKey(body.reason), true);
      } else if (result.status === 401 || result.status === 403) {
        announce('adminApp.contestants.refusals.forbidden', true);
      } else if (result.status === 400) {
        announce('adminApp.contestants.refusals.invalid', true);
      } else {
        announce('adminApp.contestants.refusals.failure', true);
      }
    };
  }
</script>

<MainContent title={contestant ? contestantName : t('adminApp.contestants.title')}>
  {#snippet heading()}
    <div class="gap-md flex w-full flex-wrap items-center justify-between">
      <h1 data-testid="admin-contestant-title">{contestant ? contestantName : t('adminApp.contestants.title')}</h1>
      <div class="gap-sm flex min-h-12 min-w-12 flex-wrap" data-testid="admin-contestant-title-actions">
        {#if contestant}
          <Button
            href={getRoute.current({
              route: 'ContestantAppNominations',
              entityType: contestant.entity.entityType,
              entityId: contestant.entity.id
            })}
            text={t('adminApp.contestants.nominations.editNominations')}
            class="w-auto"
            data-testid="admin-contestant-edit-nominations" />
          <Button
            href={getRoute.current({
              route: 'ContestantAppEntityHome',
              entityType: contestant.entity.entityType,
              entityId: contestant.entity.id
            })}
            text={t('adminApp.contestants.page.openInContestantApp')}
            class="w-auto"
            data-testid="admin-contestant-open-in-contestant-app" />
        {/if}
      </div>
    </div>
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <a class="link self-start" href={getRoute.current('AdminAppContestants')} data-testid="admin-contestant-back"
      >{t('adminApp.contestants.page.back')}</a>

    <StatusBanner
      mode="live"
      tone={status?.error ? 'error' : 'success'}
      message={status?.text ?? ''}
      data-testid="admin-contestant-status" />

    {#if !contestant}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.contestants.page.loadFailed')}
        data-testid="admin-contestant-load-failed" />
    {:else}
      {@const entity = contestant.entity}
      <section aria-labelledby="{uid}-details" class="gap-md flex flex-col" data-testid="admin-contestant-details">
        <h2 id="{uid}-details">{t('adminApp.contestants.summary.entity')}</h2>

        {#key entity.version}
          <EntityFieldsForm {entity} locales={data.locales ?? []} changed={fieldsChanged} {submit} />
        {/key}

        <form
          method="POST"
          action="?/uploadImage"
          enctype="multipart/form-data"
          use:enhance={submit}
          class="gap-sm flex flex-col"
          data-testid="admin-contestant-image-form">
          <input type="hidden" name="expectedVersion" value={entity.version} />
          <span class="font-bold">{t('adminApp.contestants.fields.image')}</span>
          {#if entity.imageUrl}
            <img
              src={entity.imageUrl}
              alt={t('adminApp.contestants.fields.image')}
              class="max-h-40 max-w-40 rounded-lg object-contain"
              data-testid="admin-contestant-image" />
          {:else}
            <p data-testid="admin-contestant-no-image">{t('adminApp.contestants.fields.noImage')}</p>
          {/if}
          <div class="gap-sm flex flex-wrap items-end">
            <FormField
              kind="file"
              label={t('adminApp.contestants.fields.image')}
              labelClass="sr-only"
              name="image"
              required
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              data-testid="admin-contestant-image-input" />
            <Button
              type="submit"
              text={t('adminApp.contestants.actions.uploadImage')}
              class="w-auto"
              data-testid="admin-contestant-image-upload" />
          </div>
        </form>

        <div class="gap-sm flex flex-wrap items-center">
          <span data-testid="admin-contestant-confirmed"
            >{t(entity.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}</span>
          <!-- The form holds no button: the confirmation outside it submits it, so no button of the dialog can. -->
          <form method="POST" action="?/setConfirmed" use:enhance={submit} bind:this={confirmForm} class="hidden">
            <input type="hidden" name="expectedVersion" value={entity.version} />
            <input type="hidden" name="confirmed" value={entity.confirmed ? 'false' : 'true'} />
          </form>
          <Button
            type="button"
            text={t(
              entity.confirmed ? 'adminApp.contestants.actions.unconfirm' : 'adminApp.contestants.actions.confirm'
            )}
            class="w-auto"
            onclick={() => confirmDialog?.openModal()}
            data-testid="admin-contestant-confirm" />
          <!-- bind: keep — confirmDialog is a $state single ref; read in the trigger's handler -->
          <ConfirmDialog
            bind:this={confirmDialog}
            tone="default"
            title={t(
              entity.confirmed
                ? 'adminApp.contestants.dialogs.unconfirm.title'
                : 'adminApp.contestants.dialogs.confirm.title'
            )}
            confirmLabel={t(
              entity.confirmed ? 'adminApp.contestants.actions.unconfirm' : 'adminApp.contestants.actions.confirm'
            )}
            onConfirm={() => confirmForm?.requestSubmit()}>
            <p data-testid="admin-contestant-confirm-body">
              {t(
                entity.confirmed
                  ? 'adminApp.contestants.dialogs.unconfirm.body'
                  : 'adminApp.contestants.dialogs.confirm.body',
                {
                  contestant: contestantName
                }
              )}
            </p>
          </ConfirmDialog>
        </div>
      </section>

      {#key nominationVersions}
        <NominationsPanel
          nominations={data.nominations ?? null}
          entityConfirmed={entity.confirmed}
          mayConfirm={data.mayConfirm ?? false}
          entityType={entity.entityType}
          {contestantName}
          pendingTasksHref={getRoute.current('AdminAppPendingTasks')}
          changed={nominationsChanged}
          {submit} />
      {/key}

      <section aria-labelledby="{uid}-accounts" class="gap-md flex flex-col" data-testid="admin-contestant-accounts">
        <h2 id="{uid}-accounts">{t('adminApp.contestants.summary.accounts')}</h2>
        {#if contestant.summary.accounts.length === 0}
          <p data-testid="admin-contestant-no-accounts">{t('adminApp.contestants.summary.noAccounts')}</p>
        {:else}
          {#each contestant.summary.accounts as account (account.user_id)}
            <AccountSummary
              {account}
              {contestantName}
              revealed={revealed[account.user_id]}
              {submit}
              data-testid="admin-contestant-account" />
          {/each}
        {/if}
      </section>

      <section
        aria-labelledby="{uid}-invitations"
        class="gap-md flex flex-col"
        data-testid="admin-contestant-invitations">
        <h2 id="{uid}-invitations">{t('adminApp.contestants.summary.invitations')}</h2>
        <InvitationList invitations={contestant.summary.invitations} {contestantName} {inviteInputId} {submit} />
      </section>

      <section aria-labelledby="{uid}-history" class="gap-md flex flex-col" data-testid="admin-contestant-history">
        <h2 id="{uid}-history">{t('adminApp.contestants.summary.history')}</h2>
        <ContestantHistory history={contestant.summary.history} />
      </section>
    {/if}
  </div>
</MainContent>
