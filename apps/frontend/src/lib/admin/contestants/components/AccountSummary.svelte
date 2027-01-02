<!--@component

# Account summary

One account of a contestant as the Admin App's contestant page shows it: the support summary and the controls an admin uses on the account.

- The summary: the address and whether it is confirmed, whether a password is set, whether it has a second sign-in step, the sign-in method, the last sign-in, the preferred language and the masked identifier, or the full one once revealed.
- The controls: reveal the identifier, change the address, send or copy a password reset link or a sign-in link, remove a second sign-in step the person has lost, and remove the account's access to the contestant. Changing the address, removing the second step and removing access ask first, in a prompt in place of the button that names the person, and removing the second step says whether the person is told by email, which takes a confirmed address; copying a link warns first, in a dialog, that the link is as good as a password.
- A privileged account, one that holds or has been invited to more access than a contestant, shows why it cannot be changed here, and none of the controls: the database refuses each of them for such an account. An account that is privileged only for editing contestants in another project too keeps one control, removing a lost second sign-in step, whose confirmation says that it applies in the other project as well.
- Every control is a form that calls a Command, whose outcome the page tells.

### Properties

- `contestant`: the contestant's type and id.
- `account`: the account.
- `contestantName`: the contestant's name, which the confirmations name.
- `revealed`: Bindable. The full identifier and the personal identifiers the identity provider gave, once revealed. Revealing them sets it.
- `mayRemoveSecondFactor`: whether the admin may remove the account's second sign-in step. Without it the control is not shown.
- `noLinkReasonId`: the id of the visible sentence that says why no link can be made; while it is set, the buttons that send or copy one are disabled and described by it.
- `send`: gives each form its Command and the page the outcome.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<AccountSummary {contestant} {account} contestantName="Anna Aalto" bind:revealed={revealed[account.user_id]} mayRemoveSecondFactor {send} />
```
-->

<script lang="ts">
  import { CONTESTANT_LINK_MAILS, PERSONAL_IDENTIFIER_KINDS } from '@openvaa/app-shared';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { localeName } from '#lib/admin/utils/localeNames.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import ContestantLinkButtons from './ContestantLinkButtons.svelte';
  import { preventImplicitSubmit, submitIfValid } from '../confirmedForm';
  import type { AccountSummaryProps } from './AccountSummary.type';

  let {
    contestant,
    account,
    contestantName,
    revealed = $bindable(),
    mayRemoveSecondFactor,
    noLinkReasonId,
    send,
    ...restProps
  }: AccountSummaryProps = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;

  const uid = $props.id();
  const headingId = `${uid}-heading`;
  const addressId = `${uid}-address`;

  let detachForm = $state<HTMLFormElement | undefined>();
  let removeSecondFactorForm = $state<HTMLFormElement | undefined>();
  let changeAddressForm = $state<HTMLFormElement | undefined>();

  const accountOf = $derived({ contestant, userId: account.user_id });
  const person = $derived(account.email ?? t('adminApp.contestants.account.noEmail'));
  const secondFactorRemovable = $derived(mayRemoveSecondFactor && account.second_factor_removable);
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
    <dd class="col-start-2" data-testid="admin-contestant-account-second-factor">
      {t(
        account.second_factor_enrolled
          ? 'adminApp.contestants.account.secondFactorSet'
          : 'adminApp.contestants.account.secondFactorNotSet'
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
    <p data-testid="admin-contestant-account-privileged">
      {t(
        secondFactorRemovable
          ? 'adminApp.contestants.account.privilegedElsewhere'
          : 'adminApp.contestants.account.privileged'
      )}
    </p>
    {#if secondFactorRemovable}
      <div>{@render secondFactorRemoval()}</div>
    {/if}
  {:else}
    {#if account.masked_identifier !== null && !revealed}
      <form
        method="POST"
        use:commandForm={send(
          'reveal',
          () => commands.revealIdentifier(accountOf),
          ({ value, personal_identifiers }) => {
            revealed = { value, personal_identifiers };
            return undefined;
          }
        )}>
        <Button type="submit" text={t('adminApp.contestants.actions.reveal')} data-testid="admin-contestant-reveal" />
      </form>
    {/if}

    <div class="gap-sm flex flex-wrap items-end">
      <!-- The form holds no button: the confirmation beside it submits it once the address is valid. -->
      <form
        method="POST"
        use:commandForm={send(
          'changeEmail',
          (fields) => commands.changeAccountEmail({ ...accountOf, email: String(fields.get('email')) }),
          ({ auditFailed, noticeFailed }) => ({
            key: auditFailed
              ? 'adminApp.contestants.notices.addressChangedAuditFailed'
              : noticeFailed
                ? 'adminApp.contestants.notices.addressChangedNoticeFailed'
                : 'adminApp.contestants.notices.addressChanged'
          })
        )}
        bind:this={changeAddressForm}
        class="grow">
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
          {contestant}
          target={{ userId: account.user_id, mail }}
          {contestantName}
          {noLinkReasonId}
          {send}
          testIdPrefix="admin-contestant" />
      {/each}

      {@render secondFactorRemoval()}

      <!-- Neither form holds a button: the confirmation outside it submits it, so no button of the dialog can. -->
      <form
        method="POST"
        use:commandForm={send('detach', () => commands.detachAccount(accountOf))}
        bind:this={detachForm}
        class="hidden">
      </form>
      <ButtonWithConfirmation
        text={t('adminApp.contestants.actions.detach')}
        color="warning"
        modalTitle={t('adminApp.contestants.dialogs.detach.title')}
        confirmLabel={t('adminApp.contestants.actions.detach')}
        onConfirm={() => detachForm?.requestSubmit()}
        data-testid="admin-contestant-detach">
        <p data-testid="admin-contestant-detach-body">
          {t('adminApp.contestants.dialogs.detach.body', { person, contestant: contestantName })}
        </p>
      </ButtonWithConfirmation>
    </div>
  {/if}
</section>

{#snippet secondFactorRemoval()}
  {#if secondFactorRemovable}
    <form
      method="POST"
      use:commandForm={send(
        'removeSecondFactor',
        () => commands.removeAccountSecondFactor(accountOf),
        () => ({
          key: account.email_confirmed
            ? 'adminApp.contestants.notices.secondFactorRemoved'
            : 'adminApp.contestants.notices.secondFactorRemovedNoAddress'
        })
      )}
      bind:this={removeSecondFactorForm}
      class="hidden">
    </form>
    <ButtonWithConfirmation
      text={t('adminApp.contestants.actions.removeSecondFactor')}
      color="warning"
      modalTitle={t('adminApp.contestants.dialogs.removeSecondFactor.title')}
      confirmLabel={t('adminApp.contestants.actions.removeSecondFactor')}
      onConfirm={() => removeSecondFactorForm?.requestSubmit()}
      data-testid="admin-contestant-remove-second-factor">
      <p data-testid="admin-contestant-remove-second-factor-body">
        {t(
          account.email_confirmed
            ? 'adminApp.contestants.dialogs.removeSecondFactor.body'
            : 'adminApp.contestants.dialogs.removeSecondFactor.bodyNoAddress',
          { person }
        )}
        {#if account.privileged}
          {t('adminApp.contestants.dialogs.removeSecondFactor.otherProject')}
        {/if}
      </p>
    </ButtonWithConfirmation>
  {/if}
{/snippet}
