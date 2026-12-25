<!--@component

# Account summary

One account of a contestant as the Admin App's contestant page shows it: the support summary and the controls an admin uses on the account.

- The summary: the address and whether it is confirmed, whether a password is set, the sign-in method, the last sign-in, the preferred language and the masked identifier, or the full one once revealed.
- The controls: reveal the identifier, change the address, send or copy a password reset link or a sign-in link, and remove the account's access to the contestant. Changing the address and removing access ask first, in a prompt in place of the button that names the person; copying a link warns first, in a dialog, that the link is as good as a password.
- A privileged account, one that holds or has been invited to more access than a contestant, shows why it cannot be changed here, and none of the controls: the database refuses each of them for such an account.
- Every control is a form posted to one of the page's actions, enhanced with `submit`.

### Properties

- `entityType`: the contestant's type.
- `account`: the account.
- `contestantName`: the contestant's name, which the confirmations name.
- `revealed`: the full identifier and the personal identifiers the identity provider gave, once revealed.
- `noLinkReasonId`: the id of the visible sentence that says why no link can be made; while it is set, the buttons that send or copy one are disabled and described by it.
- `submit`: the enhance callback of every form.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<AccountSummary entityType="candidate" {account} contestantName="Anna Aalto" revealed={revealed[account.user_id]} {submit} />
```
-->

<script lang="ts">
  import { CONTESTANT_LINK_MAILS, PERSONAL_IDENTIFIER_KINDS } from '@openvaa/app-shared';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { localeName } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import ContestantLinkButtons from './ContestantLinkButtons.svelte';
  import { preventImplicitSubmit, submitIfValid } from '../confirmedForm';
  import type { AccountSummaryProps } from './AccountSummary.type';

  let { entityType, account, contestantName, revealed, noLinkReasonId, submit, ...restProps }: AccountSummaryProps =
    $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const headingId = `${uid}-heading`;
  const addressId = `${uid}-address`;

  let detachForm = $state<HTMLFormElement | undefined>();
  let changeAddressForm = $state<HTMLFormElement | undefined>();

  const person = $derived(account.email ?? t('adminApp.contestants.account.noEmail'));
  const identifier = $derived(revealed?.value ?? account.masked_identifier);
  const lastSignIn = $derived(
    account.last_sign_in_at
      ? new Date(account.last_sign_in_at).toLocaleString(ctx.locale)
      : t('adminApp.contestants.account.neverSignedIn')
  );
  /** The name of the account's language in the interface's language, or a dash when the account has none. */
  const languageName = $derived(account.preferred_locale ? localeName(account.preferred_locale, ctx.locale) : '–');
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
    <dd data-testid="admin-contestant-account-locale">{languageName}</dd>

    {#if identifier !== null}
      <dt class="font-bold">{t('adminApp.contestants.account.identifier')}</dt>
      <dd data-testid="admin-contestant-account-identifier" class="break-all">{identifier}</dd>
    {/if}
    {#each PERSONAL_IDENTIFIER_KINDS as kind (kind)}
      {#if revealed?.personal_identifiers[kind]}
        <dt class="font-bold">{t(`adminApp.contestants.account.identifiers.${kind}`)}</dt>
        <dd data-testid="admin-contestant-account-{kind}">{revealed.personal_identifiers[kind]}</dd>
      {/if}
    {/each}
  </dl>

  {#if account.privileged}
    <p data-testid="admin-contestant-account-privileged">{t('adminApp.contestants.account.privileged')}</p>
  {:else}
    {#if account.masked_identifier !== null && !revealed}
      <form method="POST" action="?/reveal" use:enhance={submit}>
        <input type="hidden" name="userId" value={account.user_id} />
        <Button
          type="submit"
          text={t('adminApp.contestants.actions.reveal')}
          class="w-auto"
          data-testid="admin-contestant-reveal" />
      </form>
    {/if}

    <div class="gap-sm flex flex-wrap items-end">
      <!-- The form holds no button: the confirmation beside it submits it once the address is valid. -->
      <form method="POST" action="?/changeAddress" use:enhance={submit} bind:this={changeAddressForm} class="grow">
        <input type="hidden" name="userId" value={account.user_id} />
        <FormField
          type="email"
          id={addressId}
          label={t('adminApp.contestants.dialogs.changeAddress.label')}
          hint={t('adminApp.contestants.dialogs.changeAddress.body')}
          name="email"
          required
          autocomplete="off"
          onkeydown={preventImplicitSubmit}
          data-testid="admin-contestant-change-address-input" />
      </form>
      <ButtonWithConfirmation
        text={t('adminApp.contestants.actions.changeAddress')}
        modalTitle={t('adminApp.contestants.dialogs.changeAddress.title')}
        confirmLabel={t('adminApp.contestants.actions.changeAddress')}
        onConfirm={() => submitIfValid(changeAddressForm)}
        class="w-auto"
        data-testid="admin-contestant-change-address">
        <p data-testid="admin-contestant-change-address-body">
          {t('adminApp.contestants.dialogs.changeAddress.current', { person })}
          {t('adminApp.contestants.dialogs.changeAddress.body')}
        </p>
      </ButtonWithConfirmation>
    </div>

    <div class="gap-sm flex flex-wrap">
      {#each CONTESTANT_LINK_MAILS as mail (mail)}
        <ContestantLinkButtons
          {entityType}
          target={{ userId: account.user_id, mail }}
          {contestantName}
          {noLinkReasonId}
          {submit}
          testIdPrefix="admin-contestant" />
      {/each}

      <!-- The form holds no button: the confirmation outside it submits it, so no button of the dialog can. -->
      <form method="POST" action="?/detach" use:enhance={submit} bind:this={detachForm} class="hidden">
        <input type="hidden" name="userId" value={account.user_id} />
      </form>
      <ButtonWithConfirmation
        text={t('adminApp.contestants.actions.detach')}
        color="warning"
        modalTitle={t('adminApp.contestants.dialogs.detach.title')}
        confirmLabel={t('adminApp.contestants.actions.detach')}
        onConfirm={() => detachForm?.requestSubmit()}
        class="w-auto"
        data-testid="admin-contestant-detach">
        <p data-testid="admin-contestant-detach-body">
          {t('adminApp.contestants.dialogs.detach.body', { person, contestant: contestantName })}
        </p>
      </ButtonWithConfirmation>
    </div>
  {/if}
</section>
