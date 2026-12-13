<!--@component

# Account summary

One account of a contestant as the Admin App's contestant page shows it: the support summary and the controls an admin uses on the account.

- The summary: the address and whether it is confirmed, whether a password is set, the sign-in method, the last sign-in, the preferred language and the masked identifier, or the full one once revealed.
- The controls: reveal the identifier, change the address, send or copy a sign-in link, and remove the account's access to the contestant. Removing access asks first, in a dialog that names the person and the contestant; copying a link warns first that the link is as good as a password.
- A privileged account, one that holds or has been invited to more access than a contestant, shows why it cannot be changed here, and none of the controls: the database refuses each of them for such an account.
- Every control is a form posted to one of the page's actions, enhanced with `submit`.

### Properties

- `account`: the account.
- `contestantName`: the contestant's name, which the confirmations name.
- `revealed`: the full identifier, once revealed.
- `submit`: the enhance callback of every form.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<AccountSummary {account} contestantName="Anna Aalto" revealed={revealed[account.user_id]} {submit} />
```
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import CopyLinkDialog from './CopyLinkDialog.svelte';
  import type { AccountSummaryProps } from './ContestantPage.type';

  let { account, contestantName, revealed, submit, ...restProps }: AccountSummaryProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const headingId = `${uid}-heading`;
  const addressId = `${uid}-address`;

  let detachForm = $state<HTMLFormElement | undefined>();
  let detachDialog: ConfirmDialog | undefined = $state();

  const person = $derived(account.email ?? t('adminApp.contestants.account.noEmail'));
  const identifier = $derived(revealed ?? account.masked_identifier);
  const lastSignIn = $derived(
    account.last_sign_in_at
      ? new Date(account.last_sign_in_at).toLocaleString(ctx.locale)
      : t('adminApp.contestants.account.neverSignedIn')
  );
</script>

<section
  aria-labelledby={headingId}
  data-user-id={account.user_id}
  {...concatClass(restProps, 'gap-md rounded-lg border-base-300 p-md flex flex-col border')}>
  <h3 id={headingId} class="break-all">{person}</h3>

  <dl class="gap-x-md gap-y-xs grid grid-cols-[auto_1fr]">
    <dt class="font-bold">{t('adminApp.contestants.account.email')}</dt>
    <dd data-testid="admin-contestant-account-email" class="break-all">{person}</dd>
    <dd class="col-start-2" data-testid="admin-contestant-account-email-confirmed">
      {t(
        account.email_confirmed
          ? 'adminApp.contestants.account.emailConfirmed'
          : 'adminApp.contestants.account.emailUnconfirmed'
      )}
    </dd>

    <dt class="font-bold">{t('adminApp.contestants.account.signInMethod')}</dt>
    <dd data-testid="admin-contestant-account-method">
      {t(
        account.sign_in_method === 'identity-provider'
          ? 'adminApp.contestants.account.methods.identityProvider'
          : 'adminApp.contestants.account.methods.email'
      )}
    </dd>
    <dd class="col-start-2" data-testid="admin-contestant-account-password">
      {t(
        account.password_set
          ? 'adminApp.contestants.account.passwordSet'
          : 'adminApp.contestants.account.passwordNotSet'
      )}
    </dd>

    <dt class="font-bold">{t('adminApp.contestants.account.lastSignIn')}</dt>
    <dd data-testid="admin-contestant-account-last-sign-in">{lastSignIn}</dd>

    <dt class="font-bold">{t('adminApp.contestants.account.locale')}</dt>
    <dd data-testid="admin-contestant-account-locale">{account.preferred_locale ?? '–'}</dd>

    {#if identifier !== null}
      <dt class="font-bold">{t('adminApp.contestants.account.identifier')}</dt>
      <dd data-testid="admin-contestant-account-identifier" class="break-all">{identifier}</dd>
    {/if}
  </dl>

  {#if account.privileged}
    <p data-testid="admin-contestant-account-privileged">{t('adminApp.contestants.account.privileged')}</p>
  {:else}
    {#if account.masked_identifier !== null && revealed == null}
      <form method="POST" action="?/reveal" use:enhance={submit}>
        <input type="hidden" name="userId" value={account.user_id} />
        <Button
          type="submit"
          text={t('adminApp.contestants.actions.reveal')}
          class="w-auto"
          data-testid="admin-contestant-reveal" />
      </form>
    {/if}

    <form method="POST" action="?/changeAddress" use:enhance={submit} class="gap-sm flex flex-wrap items-end">
      <input type="hidden" name="userId" value={account.user_id} />
      <FormField
        kind="email"
        id={addressId}
        label={t('adminApp.contestants.dialogs.changeAddress.label')}
        hint={t('adminApp.contestants.dialogs.changeAddress.body')}
        name="email"
        required
        autocomplete="off"
        containerProps={{ class: 'grow' }}
        data-testid="admin-contestant-change-address-input" />
      <Button
        type="submit"
        text={t('adminApp.contestants.actions.changeAddress')}
        class="w-auto"
        data-testid="admin-contestant-change-address" />
    </form>

    <div class="gap-sm flex flex-wrap">
      <form method="POST" action="?/sendLink" use:enhance={submit}>
        <input type="hidden" name="userId" value={account.user_id} />
        <Button
          type="submit"
          text={t('adminApp.contestants.actions.sendLink')}
          class="w-auto"
          data-testid="admin-contestant-send-link" />
      </form>

      <CopyLinkDialog target={{ userId: account.user_id }} {contestantName} data-testid="admin-contestant-copy-link" />

      <!-- The form holds no button: the confirmation outside it submits it, so no button of the dialog can. -->
      <form method="POST" action="?/detach" use:enhance={submit} bind:this={detachForm} class="hidden">
        <input type="hidden" name="userId" value={account.user_id} />
      </form>
      <Button
        type="button"
        text={t('adminApp.contestants.actions.detach')}
        color="warning"
        class="w-auto"
        onclick={() => detachDialog?.openModal()}
        data-testid="admin-contestant-detach" />
      <!-- bind: keep — detachDialog is a $state single ref; read in the trigger's handler -->
      <ConfirmDialog
        bind:this={detachDialog}
        tone="danger"
        title={t('adminApp.contestants.dialogs.detach.title')}
        confirmLabel={t('adminApp.contestants.actions.detach')}
        onConfirm={() => detachForm?.requestSubmit()}>
        <p data-testid="admin-contestant-detach-body">
          {t('adminApp.contestants.dialogs.detach.body', { person, contestant: contestantName })}
        </p>
      </ConfirmDialog>
    </div>
  {/if}
</section>
