<!--@component

# Admin new contestant

The form a candidate or a party is created with, its first nomination and an invitation to edit it included when the admin gives them. A saved one opens in its editor; one invited by a registration code is shown with the code first, which can be read nowhere else.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { CopyableValue } from '#lib/admin/contestants/components/index.ts';
  import { invitationModes } from '#lib/admin/contestants/invitationModes.ts';
  import { contestantListHref } from '#lib/admin/contestants/listQuery.ts';
  import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
  import { NominationFields } from '#lib/admin/nominations/components/index.ts';
  import { draftOf, missingFields, nominationInput } from '#lib/admin/nominations/nominationDraft.ts';
  import { redirectOnSuccess } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { isEmailLike } from '#lib/utils/email.ts';
  import type { CollectionEditorReply, CollectionFormExtra } from '#lib/admin/collections/components/index.ts';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { InvitationMode } from '#lib/admin/contestants/invitationModes.ts';
  import type { NominationDraftField } from '#lib/admin/nominations/nominationDraft.ts';
  import type { PageProps } from './$types';

  let { data, form, params }: Omit<PageProps, 'form'> & { form: CollectionEditorReply } = $props();

  // `t`, `getRoute` and `commands` are stable references; `appSettings` is a reactive accessor and is read as `ctx.appSettings`.
  const ctx = getAdminContext();
  const { t, getRoute, commands } = ctx;

  const uid = $props.id();
  const nominationId = `${uid}-nomination`;
  const emailId = `${uid}-invitation-email`;
  const codeId = `${uid}-code`;

  const listHref = $derived(contestantListHref(getRoute.current('AdminAppContestants'), params.entityType));
  const modes = $derived(invitationModes(ctx.appSettings, params.entityType));

  let draft = $state.raw(draftOf());
  /** The nomination as it is sent; none until an election is chosen. */
  const nomination = $derived(draft.election ? nominationInput(draft, data.mayConfirm) : undefined);
  let missing = $state<Array<NominationDraftField>>([]);
  let mode = $state<InvitationMode | ''>('');
  let email = $state('');
  let emailError = $state<string | undefined>();

  /** The created contestant whose code is shown. */
  const created = $derived(form?.type === 'created' && form.code !== null ? form : null);

  $effect(() => {
    if (created) untrack(() => document.getElementById(codeId)?.focus());
  });

  function check(): Array<ErrorSummaryItem> {
    missing = draft.election && data.choices ? missingFields(draft, data.choices, params.entityType) : [];
    emailError = mode === 'email' && !isEmailLike(email) ? t('adminApp.invitations.emailMissing') : undefined;
    return [
      ...missing.map((field) => ({
        fieldId: `${nominationId}-${field}`,
        message: t(`adminApp.nominations.errors.${field}`)
      })),
      ...(emailError ? [{ fieldId: emailId, message: emailError }] : [])
    ];
  }

  /** Create the contestant with what the page's own fields hold, and open its editor unless a code is to be shown first. */
  async function create(
    values: Parameters<NonNullable<CollectionFormExtra['create']>>[0]
  ): ReturnType<NonNullable<CollectionFormExtra['create']>> {
    const result = await commands.createContestant({
      entityType: params.entityType,
      values,
      nomination,
      invitation: mode === 'email' ? { mode, email } : mode === 'code' ? { mode } : undefined
    });
    if (result.type === 'success' && result.data.code !== null) return result;
    return redirectOnSuccess(result, ({ id }) =>
      withOutcome(
        getRoute.current({ route: 'AdminAppContestantEdit', entityType: params.entityType, entityId: id }),
        'created'
      )
    );
  }
</script>

{#snippet fields()}
  {#if data.choices}
    <fieldset class="gap-md flex flex-col" data-testid="admin-new-contestant-nomination">
      <legend class="text-md mb-sm font-bold">{t('adminApp.nominations.first')}</legend>
      <NominationFields
        choices={data.choices}
        type={params.entityType}
        bind:draft
        optional
        mayConfirm={data.mayConfirm}
        {missing}
        id={nominationId}
        testId="admin-nomination" />
    </fieldset>
  {:else if data.choicesFailed}
    <StatusBanner
      mode="alert"
      tone="error"
      message={t('adminApp.nominations.choicesFailed')}
      data-testid="admin-nomination-choices-failed" />
  {/if}
  <fieldset class="gap-md flex flex-col" data-testid="admin-new-contestant-invitation">
    <legend class="text-md mb-sm font-bold">{t('adminApp.invitations.title')}</legend>
    {#if modes.length === 0}
      <p>{t('adminApp.invitations.notAllowed')}</p>
    {:else}
      <FormField
        type="select"
        name="invitation"
        label={t('adminApp.invitations.how')}
        hint={mode ? t(`adminApp.invitations.${mode}Hint`) : undefined}
        bind:value={mode}
        data-testid="admin-new-contestant-invitation-mode">
        <option value="">{t('adminApp.invitations.later')}</option>
        {#each modes as value (value)}
          <option {value}>{t(`adminApp.invitations.${value}`)}</option>
        {/each}
      </FormField>
      {#if mode === 'email'}
        <FormField
          type="email"
          id={emailId}
          name="invitation_email"
          label={t('adminApp.contestants.dialogs.createInvitation.label')}
          required
          autocomplete="off"
          error={emailError}
          bind:value={email}
          data-testid="admin-new-contestant-invitation-email" />
      {/if}
    {/if}
  </fieldset>
{/snippet}

{#if created}
  <AdminPage title={t('adminApp.invitations.added')}>
    <div class="gap-md flex w-full flex-col" data-testid="admin-new-contestant-code">
      <p id="{codeId}-shown">{t('adminApp.invitations.codeShown')}</p>
      <CopyableValue
        id={codeId}
        label={t('adminApp.contestants.dialogs.replaceInvitation.codeLabel')}
        value={created.code!}
        copiedText={t('adminApp.contestants.notices.codeCopied')}
        aria-describedby="{codeId}-shown"
        data-testid="admin-new-contestant-code" />
      <Button
        href={getRoute.current({
          route: 'AdminAppContestant',
          entityType: params.entityType,
          entityId: created.id
        })}
        variant="main"
        class="w-auto self-start"
        text={t('adminApp.invitations.openContestant')}
        data-testid="admin-new-contestant-continue" />
    </div>
  </AdminPage>
{:else}
  <CollectionEditor
    collection={CONTESTANTS[params.entityType]}
    {data}
    {form}
    {listHref}
    extra={{ fields, edits: nomination, check, create }} />
{/if}
