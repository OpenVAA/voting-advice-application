<!--@component

# Admin contestant page

One candidate or party, where an admin resolves a support case. Back returns to the contestant list as it was left, its search, filters and page included, when the page was opened from it, and to the list's first page otherwise. Open in Contestant App, beside the title, is a link to the entity's home in the Contestant App, where the admin acts as the entity in the same tab. When no address was found for the project's Contestant App, it is disabled, with the reason as its description, and so are the controls that send or copy a link; a sentence at the top of the page says why.

The parts are the tabs of one `PartTabs`, so one is shown at a time:

- **Details**: the names, edited per locale for a localized name, and the portrait or logo, saved together; and whether the contestant is confirmed, a switch of the same draft that asks before it is turned off and says what voters will see. Every write carries the version the page was loaded with, and one over a newer row is refused: the page then says so and reloads, so every form shows the current row and carries its version.
- **Nominations**: each nomination with its parent's status, symbol and confirmation, added, edited and removed by an admin who may; a nomination whose parent is requested links to the Pending tasks queue narrowed to that request. A holder of `nomination.confirm` saves a symbol, confirms or unconfirms one nomination, or confirms all that can be; a project editor confirms nothing. A write over a newer nomination is refused, and the panel says so and shows the nominations as they now are.
- **Accounts**: each account with its support summary and its controls: reveal the identifier, change the address, send or copy a password reset link or a sign-in link, remove a second sign-in step, which takes the permission `project.manage_editors`, and remove access. After access is removed, focus moves to the new-invitation address, and after a second step is removed, to the section's heading. Below the accounts, each invitation with its state; reissue, change the address of an unclaimed one, send or copy its link, or invite a new address or by a registration code, where the project lets the contestant register that way. A registration code that is made is kept above the list until the admin dismisses it, whatever else is done on the page, and focus moves to it when it is made.
- **History**: the administrator actions recorded on the contestant, with the acting admin's address.

Every form calls a Command: a write that landed reloads the page's data, and its result is announced once the reload is done.

**Messages.** Every outcome is announced from one always-mounted live region at the top of the content, outside every keyed block, so a reload that remounts a form never drops or repeats an announcement. What is shown follows the action: the outcome of a fields save appears above the fields' Save, in their save row, and a fields save refused over a newer row only in that row's static message; the outcome of every other action appears in the banner at the top of the page. Both visible copies are static, so nothing is announced twice, and both can be dismissed.

### Tracking events

- `adminContestants_linkMade`: sent with the `entityType`, the kind of link as `mail` and the `action` `send` when a link is sent; `CopyLinkDialog` sends it for a copied one.
- `adminContestants_codesCreated`: sent with the `entityType` and `created` 1 when a registration code is made.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { PartTabs } from '#lib/admin/components/partTabs/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import {
    AccountSummary,
    ContestantHistory,
    EntityFieldsForm,
    InvitationList,
    NominationsPanel
  } from '#lib/admin/contestants/components/index.ts';
  import { contestantDisplayName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { invitationModes } from '#lib/admin/contestants/invitationModes.ts';
  import { refusalKey } from '#lib/admin/contestants/labels.ts';
  import { parentName } from '#lib/admin/contestants/nominationParent.ts';
  import { confirmedUnderAll } from '#lib/admin/nominations/labels.ts';
  import { PENDING_TASKS_QUERY } from '#lib/admin/pendingTasks/listQuery.ts';
  import { actionRefusal, refusalReason } from '#lib/admin/utils/actionRefusal.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { ROUTE } from '#lib/routes/index.ts';
  import { afterNavigate, refreshAll } from '$app/navigation';
  import type { NominationPanelElement } from '@openvaa/app-shared';
  import type { AccountSummaryProps } from '#lib/admin/contestants/components/index.ts';
  import type {
    ContestantAnnouncement,
    ContestantWrite,
    ContestantWriteFailure
  } from '#lib/admin/contestants/contestantWrite.type.ts';
  import type { ActionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import type { CommandFormOptions } from '#lib/commands/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageProps } from './$types';

  let { data, params }: PageProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  const uid = $props.id();
  const inviteInputId = `${uid}-invite`;
  const issuedCodeInputId = `${uid}-issued-code`;
  const accountsHeadingId = `${uid}-accounts`;

  /** What is said once each write has landed, for those whose form gives no announcement. */
  const NOTICE_KEYS: Readonly<Partial<Record<ContestantWrite, TranslationKey>>> = {
    saveFields: 'adminApp.contestants.notices.saved',
    detach: 'adminApp.contestants.notices.detached',
    invite: 'adminApp.contestants.notices.invitationCreated'
  };

  /** The message of each way a write is refused with no reason of its own. */
  const REFUSAL_KEYS = {
    forbidden: 'adminApp.contestants.refusals.forbidden',
    invalid: 'adminApp.contestants.refusals.invalid',
    failed: 'adminApp.contestants.refusals.failure'
  } as const satisfies Record<ActionRefusal, TranslationKey>;

  const contestant = $derived(data.contestant);
  const contestantName = $derived.by(() => {
    if (!contestant) return '';
    const { entity } = contestant;
    return contestantDisplayName(entity.entityType, entity, ctx.locale, t('adminApp.contestants.noName'));
  });

  /** The latest result: its text, whether it is an error, the write it answers, and whether it is a refusal over a newer row. */
  let status = $state<{ text: string; error: boolean; source: string; conflict?: boolean } | null>(null);
  /** The latest result when a fields save made it and the fields' save row shows it, not the page-top banner; a refusal over a newer row is shown by the row's own static message instead. */
  const fieldsStatus = $derived(status?.source === 'saveFields' && !status.conflict ? status : null);
  /** The latest result when another write made it, shown at the top of the page. */
  const pageStatus = $derived(status?.source === 'saveFields' ? null : status);
  /** The registration code last made, kept until it is dismissed. */
  let issuedCode = $state<string | null>(null);
  /** The full identifiers revealed, by account. */
  let revealed = $state<Record<string, AccountSummaryProps['revealed']>>({});
  /** Whether the last fields save was refused because the entity had changed. */
  let fieldsChanged = $state(false);
  /** Whether the last nomination write was refused because a nomination had changed. */
  let nominationsChanged = $state(false);

  /** The writes of the nominations panel's rows. */
  const NOMINATION_WRITES: ReadonlySet<ContestantWrite> = new Set([
    'confirmNomination',
    'unconfirmNomination',
    'confirmAllNominations',
    'saveSymbol'
  ]);

  /** Whether the admin may remove an account's second sign-in step; an unread list of permissions leaves it to the database. */
  const mayRemoveSecondFactor = $derived(!data.permissions || data.permissions.includes('project.manage_editors'));

  /** How many nominations lose their confirmation when the contestant loses its. */
  const confirmedUnder = $derived(confirmedUnderAll(data.nominations ?? []));

  /** The contestant list the page was opened from, with its search, filters and page, or the list's first page when it was opened from anywhere else. */
  let backHref = $state(
    untrack(() => getRoute.current({ route: 'AdminAppContestantList', entityType: params.entityType }))
  );
  afterNavigate(({ from }) => {
    if (from?.route.id === ROUTE.AdminAppContestantList) backHref = from.url.pathname + from.url.search;
  });

  /** The Pending tasks queue narrowed to the request of a nomination's parent. */
  function pendingTasksHref(nomination: NominationPanelElement): string {
    return PENDING_TASKS_QUERY.href(getRoute.current('AdminAppPendingTasks'), {
      kind: contestant?.entity.entityType === 'candidate' ? 'requested-party' : 'requested-alliance',
      election: nomination.election_id,
      q: parentName(nomination, ctx.locale),
      page: 1
    });
  }

  function announce(source: string, { key, params, error = false }: ContestantAnnouncement, conflict = false): void {
    status = { text: t(key, params), error, source, conflict };
  }

  /** What a write that landed is announced as, when its form gives no announcement of its own. */
  function noticeOf(write: ContestantWrite): ContestantAnnouncement | undefined {
    const key = NOTICE_KEYS[write];
    return key && { key };
  }

  /** Gives a form its Command, and does what follows the write. See `ContestantFormSend`. */
  function send<TSuccess, TFailure extends ContestantWriteFailure>(
    write: ContestantWrite,
    run: CommandFormOptions<TSuccess, TFailure>['run'],
    onDone?: (data: TSuccess) => ContestantAnnouncement | undefined
  ): CommandFormOptions<TSuccess, TFailure> {
    return {
      run,
      submit: () => {
        status = null;
        function refuse(key: TranslationKey): void {
          announce(write, { key, error: true });
        }
        return async ({ result, update }) => {
          if (result.type === 'success') {
            // The result is announced once the page's data has reloaded, so the status line never reports a write the page does not show yet.
            const codeBefore = issuedCode;
            const announcement = onDone ? onDone(result.data) : noticeOf(write);
            if (announcement?.reload === false) return announce(write, announcement);
            if (NOMINATION_WRITES.has(write)) nominationsChanged = false;
            if (write === 'saveFields') fieldsChanged = false;
            try {
              await update({ reset: write !== 'saveFields' && write !== 'saveSymbol' });
            } finally {
              if (announcement) announce(write, announcement);
            }
            if (write === 'detach') document.getElementById(inviteInputId)?.focus();
            if (write === 'removeSecondFactor') document.getElementById(accountsHeadingId)?.focus();
            if (issuedCode !== codeBefore) document.getElementById(issuedCodeInputId)?.focus();
            return;
          }
          if (result.type !== 'failure') return refuse(REFUSAL_KEYS.failed);
          const { type, outcome, errors } = result.data;
          // A refusal over a newer row reloads the page's data and is announced only then, so by the time the refusal is shown every form shows the current row and carries its version. Any other failure leaves the forms and the data as they are.
          if (type === 'changed') {
            try {
              await refreshAll();
            } finally {
              fieldsChanged = write === 'saveFields';
              nominationsChanged = NOMINATION_WRITES.has(write);
              const key = nominationsChanged
                ? 'adminApp.contestants.nominations.changed'
                : 'adminApp.contestants.changed';
              announce(write, { key, error: true }, fieldsChanged);
            }
          } else if (type === 'nominationRefused') {
            refuse(
              outcome === 'parent-unconfirmed'
                ? 'adminApp.nominations.refusals.parentUnconfirmed'
                : contestant?.entity.entityType === 'organization'
                  ? 'adminApp.contestants.nominations.refused.organization'
                  : 'adminApp.contestants.nominations.refused.candidate'
            );
          } else if (type === 'refused') {
            refuse(refusalKey(refusalReason(result)));
          } else if (type === 'invalid') {
            const missing = errors?.some(({ code }) => code.startsWith('missing'));
            refuse(refusalKey(missing ? 'name-missing' : 'invalid'));
          } else {
            refuse(REFUSAL_KEYS[actionRefusal(result)]);
          }
        };
      }
    };
  }

  ////////////////////////////////////////////////////////////////////
  // The links into the Contestant App
  ////////////////////////////////////////////////////////////////////

  const NO_CONTESTANT_APP_ID = 'admin-contestant-no-contestant-app';

  /** Whether the project's Contestant App has no address to link to. */
  const noContestantApp = $derived(data.contestantAppOrigin === null);

  /** The address of the contestant's home in the Contestant App, on the host that serves it. */
  const contestantAppHref = $derived(
    !contestant || data.contestantAppOrigin === null
      ? undefined
      : `${data.contestantAppOrigin ?? ''}${getRoute.current({ route: 'ContestantAppEntityHome', entityType: contestant.entity.entityType, entityId: contestant.entity.id })}`
  );
</script>

{#snippet detailsPart()}
  {#if contestant}
    {@const entity = contestant.entity}
    <section aria-labelledby="{uid}-details" class="gap-md flex flex-col" data-testid="admin-contestant-details">
      <h2 id="{uid}-details" class="sr-only">{t('adminApp.contestants.summary.entity')}</h2>

      {#key entity.version}
        <EntityFieldsForm
          {entity}
          name={contestantName}
          changed={fieldsChanged}
          {confirmedUnder}
          visibility={data.visibility ?? undefined}
          {send}
          status={fieldsStatus
            ? { message: fieldsStatus.text, tone: fieldsStatus.error ? 'error' : 'success' }
            : undefined} />
      {/key}
    </section>
  {/if}
{/snippet}

{#snippet nominationsPart()}
  {#if contestant}
    {@const entity = contestant.entity}
    <NominationsPanel
      nominations={data.nominations ?? null}
      entityConfirmed={entity.confirmed}
      mayConfirm={data.mayConfirm ?? false}
      entityId={entity.id}
      entityType={entity.entityType}
      {contestantName}
      choices={data.mayEdit ? data.choices : null}
      rowForms={{ send, pendingTasksHref, changed: nominationsChanged }}
      onSaved={(text) => {
        nominationsChanged = false;
        status = { text, error: false, source: 'nominations' };
      }} />
    {#if data.mayEdit && data.nominations && !data.choices}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.nominations.choicesFailed')}
        data-testid="admin-nomination-choices-failed" />
    {/if}
  {/if}
{/snippet}

{#snippet accountsPart()}
  {#if contestant}
    {@const entity = contestant.entity}
    <section aria-labelledby={accountsHeadingId} class="gap-md flex flex-col" data-testid="admin-contestant-accounts">
      <h2 id={accountsHeadingId} tabindex="-1">{t('adminApp.contestants.summary.accounts')}</h2>
      {#if contestant.summary.accounts.length === 0}
        <p data-testid="admin-contestant-no-accounts">{t('adminApp.contestants.summary.noAccounts')}</p>
      {:else}
        {#each contestant.summary.accounts as account (account.user_id)}
          <AccountSummary
            contestant={{ type: contestant.type, id: entity.id }}
            {account}
            {contestantName}
            bind:revealed={revealed[account.user_id]}
            {mayRemoveSecondFactor}
            noLinkReasonId={noContestantApp ? NO_CONTESTANT_APP_ID : undefined}
            {send}
            data-testid="admin-contestant-account" />
        {/each}
      {/if}
    </section>

    <section
      aria-labelledby="{uid}-invitations"
      class="gap-md flex flex-col"
      data-testid="admin-contestant-invitations">
      <h2 id="{uid}-invitations">{t('adminApp.contestants.summary.invitations')}</h2>
      <InvitationList
        contestant={{ type: contestant.type, id: entity.id }}
        invitations={contestant.summary.invitations}
        bind:issuedCode
        {contestantName}
        modes={invitationModes(ctx.appSettings, contestant.type)}
        {inviteInputId}
        {issuedCodeInputId}
        noLinkReason={noContestantApp ? t('adminApp.contestants.page.noContestantAppHost') : undefined}
        {send} />
    </section>
  {/if}
{/snippet}

{#snippet historyPart()}
  {#if contestant}
    {@const entity = contestant.entity}
    <section aria-labelledby="{uid}-history" class="gap-md flex flex-col" data-testid="admin-contestant-history">
      <h2 id="{uid}-history" class="sr-only">{t('adminApp.contestants.summary.history')}</h2>
      <ContestantHistory history={contestant.summary.history} entityType={entity.entityType} />
    </section>
  {/if}
{/snippet}

<AdminPage
  title={contestant ? contestantName : t('adminApp.contestants.title')}
  back={{ href: backHref, label: t('adminApp.contestants.page.back'), testId: 'admin-contestant-back' }}
  secondaryActions={contestant
    ? [
        {
          label: t('adminApp.contestants.page.openInContestantApp'),
          icon: 'previewProfile',
          showLabel: true,
          href: contestantAppHref,
          disabled: noContestantApp,
          disabledReason: t('adminApp.contestants.page.noContestantAppHost'),
          testId: 'admin-contestant-open-in-contestant-app'
        }
      ]
    : undefined}>
  {#snippet actions()}
    {#if contestant}
      <Button
        href={getRoute.current({
          route: 'AdminAppContestantEdit',
          entityType: contestant.type,
          entityId: contestant.entity.id
        })}
        variant="main"
        icon="create"
        text={t('adminApp.entities.editAll')}
        class="w-auto"
        data-testid="admin-contestant-edit-all" />
    {/if}
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-contestant-announcer">
      {status?.text ?? ''}
    </div>

    {#if contestant && noContestantApp}
      <p id={NO_CONTESTANT_APP_ID} data-testid={NO_CONTESTANT_APP_ID}>
        {t('adminApp.contestants.page.noContestantAppHost')}
      </p>
    {/if}

    <StatusBanner
      mode="static"
      dismissible
      tone={pageStatus?.error ? 'error' : 'success'}
      message={pageStatus?.text ?? ''}
      dismissKey={pageStatus}
      data-testid="admin-contestant-status" />

    {#if !contestant}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.contestants.page.loadFailed')}
        data-testid="admin-contestant-load-failed" />
    {:else}
      <PartTabs
        label={t('adminApp.contestants.page.parts')}
        testIdPrefix="admin-contestant"
        tabs={[
          { id: 'details', label: t('adminApp.contestants.summary.entity'), content: detailsPart },
          { id: 'nominations', label: t('adminApp.contestants.nominations.title'), content: nominationsPart },
          { id: 'accounts', label: t('adminApp.contestants.summary.accounts'), content: accountsPart },
          { id: 'history', label: t('adminApp.contestants.summary.history'), content: historyPart }
        ]} />
    {/if}
  </div>
</AdminPage>
