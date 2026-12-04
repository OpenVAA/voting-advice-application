<!--@component

# Admin contestant page

One candidate or party, where an admin resolves a support case. Open in Contestant App, beside the title, is a link to the entity's home in the Contestant App, where the admin acts as the entity in the same tab.

- **Details**: the names, edited per locale for a localized name; the portrait; and whether the contestant is confirmed, set and cleared behind a dialog that says what voters will see. Every write carries the version the page was loaded with, and one over a newer row is refused: the page then says so and reloads, so every form shows the current row and carries its version.
- **Accounts**: each account with its support summary and its controls: reveal the identifier, change the address, send or copy a sign-in link, remove access. After access is removed, focus moves to the new-invitation address.
- **Invitations**: each invitation with its state; reissue, change the address of an unclaimed one, send or copy its link, or invite a new address.
- **History**: the administrator actions recorded on the contestant, with the acting admin's address.

Every form is enhanced: its result is announced in the page's status line, and a write that landed reloads the page's data.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import {
    AccountSummary,
    ContestantHistory,
    EntityFieldsForm,
    InvitationList
  } from '#lib/admin/contestants/components/index.ts';
  import { refusalKey } from '#lib/admin/contestants/labels.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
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
    linkSent: 'adminApp.contestants.notices.linkSent'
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

  let confirmForm = $state<HTMLFormElement | undefined>();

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
        }
        await update({ reset: name !== 'saveFields' });
        if (body?.type === 'done' && body.notice === 'detached') document.getElementById(inviteInputId)?.focus();
        return;
      }
      // A refusal over a newer row reloads the page's data and is announced only then, so by the time the refusal is shown every form shows the current row and carries its version. Any other failure leaves the forms and the data as they are.
      if (body?.type === 'changed') {
        try {
          await invalidateAll();
        } finally {
          fieldsChanged = name === 'saveFields';
          announce('adminApp.contestants.changed', true);
        }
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
      <div class="min-h-12 min-w-12" data-testid="admin-contestant-title-actions">
        {#if contestant}
          <a
            class="btn btn-primary"
            href={getRoute.current({
              route: 'ContestantAppEntityHome',
              entityType: contestant.entity.entityType,
              entityId: contestant.entity.id
            })}
            data-testid="admin-contestant-open-in-contestant-app"
            >{t('adminApp.contestants.page.openInContestantApp')}</a>
        {/if}
      </div>
    </div>
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <a class="link self-start" href={getRoute.current('AdminAppContestants')} data-testid="admin-contestant-back"
      >{t('adminApp.contestants.page.back')}</a>

    <p role="status" aria-live="polite" class={status?.error ? 'text-error' : ''} data-testid="admin-contestant-status">
      {status?.text ?? ''}
    </p>

    {#if !contestant}
      <p class="text-error" role="alert" data-testid="admin-contestant-load-failed">
        {t('adminApp.contestants.page.loadFailed')}
      </p>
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
            <label class="flex flex-col">
              <span class="sr-only">{t('adminApp.contestants.fields.image')}</span>
              <input
                type="file"
                name="image"
                required
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                class="file-input file-input-bordered"
                data-testid="admin-contestant-image-input" />
            </label>
            <button type="submit" class="btn btn-outline" data-testid="admin-contestant-image-upload"
              >{t('adminApp.contestants.actions.uploadImage')}</button>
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
          <ButtonWithConfirmation
            text={t(
              entity.confirmed ? 'adminApp.contestants.actions.unconfirm' : 'adminApp.contestants.actions.confirm'
            )}
            modalTitle={t(
              entity.confirmed
                ? 'adminApp.contestants.dialogs.unconfirm.title'
                : 'adminApp.contestants.dialogs.confirm.title'
            )}
            confirmLabel={t(
              entity.confirmed ? 'adminApp.contestants.actions.unconfirm' : 'adminApp.contestants.actions.confirm'
            )}
            onConfirm={() => confirmForm?.requestSubmit()}
            data-testid="admin-contestant-confirm">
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
          </ButtonWithConfirmation>
        </div>
      </section>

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
