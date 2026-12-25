<!--@component

# Admin contestant page

One candidate or party, where an admin resolves a support case. Back returns to the contestant list as it was left, its search, filters and page included, when the page was opened from it, and to the list's first page otherwise. Open in Contestant App, beside the title, is a link to the entity's home in the Contestant App, where the admin acts as the entity in the same tab; Edit nominations beside it opens the entity's nominations there. Both are disabled, as are the buttons that send or copy a link, and a sentence beside the two links says why, when no address was found for the project's Contestant App.

- **Details**: the names, edited per locale for a localized name; the portrait; and whether the contestant is confirmed, set and cleared behind a dialog that says what voters will see. Every write carries the version the page was loaded with, and one over a newer row is refused: the page then says so and reloads, so every form shows the current row and carries its version.
- **Nominations**: each nomination with its parent's status, symbol and confirmation, added, edited and removed by an admin who may; a nomination whose parent is requested links to the Pending tasks queue narrowed to that request. A holder of `nomination.confirm` saves a symbol, confirms or unconfirms one nomination, or confirms all that can be; a project editor confirms nothing. A write over a newer nomination is refused, and the panel says so and shows the nominations as they now are.
- **Accounts**: each account with its support summary and its controls: reveal the identifier, change the address, send or copy a password reset link or a sign-in link, remove access. After access is removed, focus moves to the new-invitation address.
- **Invitations**: each invitation with its state; reissue, change the address of an unclaimed one, send or copy its link, or invite a new address or by a registration code, where the project lets the contestant register that way. A registration code that is made is kept above the list until the admin dismisses it, whatever else is done on the page, and focus moves to it when it is made.
- **History**: the administrator actions recorded on the contestant, with the acting admin's address.

Every form is enhanced: a write that landed reloads the page's data, and its result is announced once the reload is done.

**Messages.** Every outcome is announced from one always-mounted live region at the top of the content, outside every keyed block, so a reload that remounts a form never drops or repeats an announcement. What is shown follows the action: the outcome of a fields save appears above the fields' Save, in their save row, and a fields save refused over a newer row only in that row's static message; the outcome of every other action appears in the banner at the top of the page. Both visible copies are static, so nothing is announced twice, and both can be dismissed.

### Tracking events

- `adminContestants_linkMade`: sent with the `entityType`, the kind of link as `mail` and the `action` `send` when a link is sent; `CopyLinkDialog` sends it for a copied one.
- `adminContestants_codesCreated`: sent with the `entityType` and `created` 1 when a registration code is made.
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { VisibilityNote } from '#lib/admin/components/visibilityNote/index.ts';
  import {
    AccountSummary,
    ContestantHistory,
    EntityFieldsForm,
    InvitationList,
    NominationsPanel
  } from '#lib/admin/contestants/components/index.ts';
  import { contestantDisplayName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { invitationModes } from '#lib/admin/contestants/invitationModes.ts';
  import { LINK_KEYS, refusalKey } from '#lib/admin/contestants/labels.ts';
  import { parentName } from '#lib/admin/contestants/nominationParent.ts';
  import { ACCEPTED_IMAGE_TYPES } from '#lib/admin/imageUpload.ts';
  import { confirmedUnderAll } from '#lib/admin/nominations/labels.ts';
  import { PENDING_TASKS_QUERY } from '#lib/admin/pendingTasks/listQuery.ts';
  import { actionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { ROUTE } from '#lib/routes/index.ts';
  import { applyAction, enhance } from '$app/forms';
  import { afterNavigate, refreshAll } from '$app/navigation';
  import type { NominationPanelElement } from '@openvaa/app-shared';
  import type { AccountSummaryProps } from '#lib/admin/contestants/components/index.ts';
  import type { ActionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t`, `getRoute` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, track } = ctx;

  const uid = $props.id();
  const inviteInputId = `${uid}-invite`;
  const issuedCodeInputId = `${uid}-issued-code`;

  const NOTICE_KEYS = {
    detached: 'adminApp.contestants.notices.detached',
    invitationCreated: 'adminApp.contestants.notices.invitationCreated',
    invitationReplaced: 'adminApp.contestants.notices.invitationReplaced',
    codeCreated: 'adminApp.invitations.codeCreated',
    addressChanged: 'adminApp.contestants.notices.addressChanged',
    addressChangedNoticeFailed: 'adminApp.contestants.notices.addressChangedNoticeFailed',
    addressChangedAuditFailed: 'adminApp.contestants.notices.addressChangedAuditFailed',
    linkSent: LINK_KEYS['sign-in'].sent,
    resetSent: LINK_KEYS.recovery.sent,
    nominationConfirmed: 'adminApp.contestants.nominations.notices.nominationConfirmed',
    nominationUnconfirmed: 'adminApp.contestants.nominations.notices.nominationUnconfirmed',
    symbolSaved: 'adminApp.contestants.nominations.notices.symbolSaved',
    nominationsConfirmed: 'adminApp.contestants.nominations.notices.nominationsConfirmed'
  } as const satisfies Record<string, TranslationKey>;

  /** The message of each way an action is refused with no reason of its own. */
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

  /** The latest result: its text, whether it is an error, the action it answers, and whether it is a refusal over a newer row. */
  let status = $state<{ text: string; error: boolean; source: string; conflict?: boolean } | null>(null);
  /** The latest result when a fields save made it and the fields' save row shows it, not the page-top banner; a refusal over a newer row is shown by the row's own static message instead. */
  const fieldsStatus = $derived(status?.source === 'saveFields' && !status.conflict ? status : null);
  /** The latest result when another action made it, shown at the top of the page. */
  const pageStatus = $derived(status?.source === 'saveFields' ? null : status);
  /** The registration code last made, kept until it is dismissed. */
  let issuedCode = $state<string | null>(null);
  /** The full identifiers revealed, by account. */
  let revealed = $state<Record<string, AccountSummaryProps['revealed']>>({});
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

  /** How many nominations lose their confirmation when the contestant loses its. */
  const confirmedUnder = $derived(confirmedUnderAll(data.nominations ?? []));

  let confirmForm = $state<HTMLFormElement | undefined>();
  let confirmDialog: ConfirmDialog | undefined = $state();

  /** The contestant list the page was opened from, with its search, filters and page, or the list's first page when it was opened from anywhere else. */
  let backHref = $state(getRoute.current('AdminAppContestants'));
  afterNavigate(({ from }) => {
    if (from?.route.id === ROUTE.AdminAppContestants) backHref = from.url.pathname + from.url.search;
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

  function announce(
    source: string,
    key: TranslationKey,
    error = false,
    params?: Record<string, string>,
    conflict = false
  ): void {
    status = { text: t(key, params), error, source, conflict };
  }

  /** Send the usage event of an action that landed, if it has one. */
  function trackDone(name: string, notice: unknown): void {
    if (!contestant) return;
    const { type: entityType } = contestant;
    if (name === 'sendLink')
      track('adminContestants_linkMade', {
        entityType,
        mail: notice === 'resetSent' ? 'recovery' : 'sign-in',
        action: 'send'
      });
    else if (name === 'createCode') track('adminContestants_codesCreated', { entityType, created: 1 });
  }

  /** The enhance callback of every form on the page. */
  function submit({ action }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    status = null;
    const name = action.search.replace(/^\?\//, '');
    function say(key: TranslationKey, error = false, params?: Record<string, string>): void {
      announce(name, key, error, params);
    }
    return async ({ result, update }) => {
      if (result.type === 'redirect' || result.type === 'error') {
        if (result.type === 'redirect') return applyAction(result);
        say('adminApp.contestants.refusals.failure', true);
        return;
      }
      const body = result.data;
      if (result.type === 'success') {
        // The result is announced once the page's data has reloaded, so the status line never reports a write the page does not show yet.
        const announcements: Array<Parameters<typeof say>> = [];
        if (NOMINATION_ACTIONS.has(name)) nominationsChanged = false;
        if (body?.type === 'saved') {
          fieldsChanged = false;
          announcements.push(['adminApp.contestants.notices.saved']);
        } else if (body?.type === 'revealed' && typeof body.userId === 'string') {
          revealed[body.userId] = { value: body.value, personal_identifiers: body.personal_identifiers };
        } else if (body?.type === 'done') {
          trackDone(name, body.notice);
          const notice =
            typeof body.notice === 'string' && Object.hasOwn(NOTICE_KEYS, body.notice) ? body.notice : null;
          if (notice) announcements.push([NOTICE_KEYS[notice as keyof typeof NOTICE_KEYS]]);
          if (typeof body.code === 'string') issuedCode = body.code;
        } else if (body?.type === 'partial' && Array.isArray(body.results)) {
          const results: Array<{ outcome?: unknown }> = body.results;
          announcements.push([
            'adminApp.contestants.nominations.partial',
            true,
            {
              done: String(results.filter(({ outcome }) => outcome === 'done').length),
              total: String(results.length)
            }
          ]);
        }
        try {
          await update({ reset: name !== 'saveFields' && name !== 'saveNominationSymbol' });
        } finally {
          for (const args of announcements) say(...args);
        }
        if (body?.type === 'done' && body.notice === 'detached') document.getElementById(inviteInputId)?.focus();
        if (body?.type === 'done' && typeof body.code === 'string') document.getElementById(issuedCodeInputId)?.focus();
        return;
      }
      // A refusal over a newer row reloads the page's data and is announced only then, so by the time the refusal is shown every form shows the current row and carries its version. Any other failure leaves the forms and the data as they are.
      if (body?.type === 'changed') {
        try {
          await refreshAll();
        } finally {
          fieldsChanged = name === 'saveFields';
          nominationsChanged = NOMINATION_ACTIONS.has(name);
          announce(
            name,
            nominationsChanged ? 'adminApp.contestants.nominations.changed' : 'adminApp.contestants.changed',
            true,
            undefined,
            fieldsChanged
          );
        }
      } else if (body?.type === 'nominationRefused') {
        say(
          body.outcome === 'parent-unconfirmed'
            ? 'adminApp.nominations.refusals.parentUnconfirmed'
            : contestant?.entity.entityType === 'organization'
              ? 'adminApp.contestants.nominations.refused.organization'
              : 'adminApp.contestants.nominations.refused.candidate',
          true
        );
      } else if (body?.type === 'refused') {
        say(refusalKey(body.reason), true);
      } else {
        say(REFUSAL_KEYS[actionRefusal(result)], true);
      }
    };
  }

  ////////////////////////////////////////////////////////////////////
  // The links into the Contestant App
  ////////////////////////////////////////////////////////////////////

  const NO_CONTESTANT_APP_ID = 'admin-contestant-no-contestant-app';

  /** Whether the project's Contestant App has no address to link to. */
  const noContestantApp = $derived(data.contestantAppOrigin === null);

  /**
   * The address of one of the contestant's pages in the Contestant App, on the host that serves it.
   * @param route - The page.
   */
  function contestantAppHref(route: 'ContestantAppNominations' | 'ContestantAppEntityHome'): string | undefined {
    if (!contestant || noContestantApp) return undefined;
    const { entityType, id: entityId } = contestant.entity;
    return `${data.contestantAppOrigin ?? ''}${getRoute.current({ route, entityType, entityId })}`;
  }
</script>

<AdminPage title={contestant ? contestantName : t('adminApp.contestants.title')}>
  {#snippet heading()}
    <div class="gap-md flex w-full flex-wrap items-center justify-between">
      <h1 data-testid="admin-contestant-title">{contestant ? contestantName : t('adminApp.contestants.title')}</h1>
      <div class="gap-sm flex min-h-12 min-w-12 flex-wrap" data-testid="admin-contestant-title-actions">
        {#if contestant}
          <Button
            href={getRoute.current({
              route: 'AdminAppContestantEdit',
              entityType: contestant.type,
              entityId: contestant.entity.id
            })}
            text={t('adminApp.entities.editAll')}
            class="w-auto"
            data-testid="admin-contestant-edit-all" />
          <Button
            href={contestantAppHref('ContestantAppNominations')}
            disabled={noContestantApp}
            disabledReasonId={noContestantApp ? NO_CONTESTANT_APP_ID : undefined}
            text={t('adminApp.contestants.nominations.editNominations')}
            class="w-auto"
            data-testid="admin-contestant-edit-nominations" />
          <Button
            href={contestantAppHref('ContestantAppEntityHome')}
            disabled={noContestantApp}
            disabledReasonId={noContestantApp ? NO_CONTESTANT_APP_ID : undefined}
            variant="prominent"
            text={t('adminApp.contestants.page.openInContestantApp')}
            class="w-auto"
            data-testid="admin-contestant-open-in-contestant-app" />
        {/if}
      </div>
      {#if contestant && noContestantApp}
        <p id={NO_CONTESTANT_APP_ID} class="w-full" data-testid={NO_CONTESTANT_APP_ID}>
          {t('adminApp.contestants.page.noContestantAppHost')}
        </p>
      {/if}
    </div>
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-contestant-announcer">
      {status?.text ?? ''}
    </div>

    <a class="link self-start" href={backHref} data-testid="admin-contestant-back"
      >{t('adminApp.contestants.page.back')}</a>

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
      {@const entity = contestant.entity}
      <section aria-labelledby="{uid}-details" class="gap-md flex flex-col" data-testid="admin-contestant-details">
        <h2 id="{uid}-details">{t('adminApp.contestants.summary.entity')}</h2>

        {#key entity.version}
          <EntityFieldsForm
            {entity}
            changed={fieldsChanged}
            {submit}
            status={fieldsStatus
              ? { message: fieldsStatus.text, tone: fieldsStatus.error ? 'error' : 'success', key: fieldsStatus }
              : undefined} />
        {/key}

        <form
          method="POST"
          action="?/uploadImage"
          enctype="multipart/form-data"
          use:enhance={submit}
          class="gap-sm flex flex-col"
          data-testid="admin-contestant-image-form">
          <input type="hidden" name="expectedVersion" value={entity.version} />
          <span class="font-bold">{t(`common.entityImage.${entity.entityType}`)}</span>
          {#if entity.imageUrl}
            <img
              src={entity.imageUrl}
              alt={t(`common.entityImage.${entity.entityType}`)}
              class="max-h-40 max-w-40 rounded-lg object-contain"
              data-testid="admin-contestant-image" />
          {:else}
            <p data-testid="admin-contestant-no-image">{t('adminApp.contestants.fields.noImage')}</p>
          {/if}
          <div class="gap-sm flex flex-wrap items-end">
            <FormField
              type="file"
              label={t(`common.entityImage.${entity.entityType}`)}
              labelClass="sr-only"
              name="image"
              required
              accept={ACCEPTED_IMAGE_TYPES.join(',')}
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
            {#if entity.confirmed && confirmedUnder > 0}
              <p class="mt-md" data-testid="admin-contestant-also-unconfirms">
                {t('adminApp.nominations.alsoUnconfirms', { count: confirmedUnder })}
              </p>
            {/if}
            {#if data.visibility}
              <VisibilityNote
                class="mt-md"
                name={contestantName}
                visibility={data.visibility}
                confirmed={!entity.confirmed}
                prospective
                data-testid="admin-contestant-visibility" />
            {/if}
          </ConfirmDialog>
        </div>
      </section>

      <NominationsPanel
        nominations={data.nominations ?? null}
        entityConfirmed={entity.confirmed}
        mayConfirm={data.mayConfirm ?? false}
        entityType={entity.entityType}
        {contestantName}
        choices={data.mayEdit ? data.choices : null}
        rowForms={{ submit, pendingTasksHref, changed: nominationsChanged }}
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

      <section aria-labelledby="{uid}-accounts" class="gap-md flex flex-col" data-testid="admin-contestant-accounts">
        <h2 id="{uid}-accounts">{t('adminApp.contestants.summary.accounts')}</h2>
        {#if contestant.summary.accounts.length === 0}
          <p data-testid="admin-contestant-no-accounts">{t('adminApp.contestants.summary.noAccounts')}</p>
        {:else}
          {#each contestant.summary.accounts as account (account.user_id)}
            <AccountSummary
              entityType={contestant.type}
              {account}
              {contestantName}
              revealed={revealed[account.user_id]}
              noLinkReasonId={noContestantApp ? NO_CONTESTANT_APP_ID : undefined}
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
        <InvitationList
          entityType={contestant.type}
          invitations={contestant.summary.invitations}
          bind:issuedCode
          {contestantName}
          modes={invitationModes(ctx.appSettings, contestant.type)}
          {inviteInputId}
          {issuedCodeInputId}
          noLinkReasonId={noContestantApp ? NO_CONTESTANT_APP_ID : undefined}
          {submit} />
      </section>

      <section aria-labelledby="{uid}-history" class="gap-md flex flex-col" data-testid="admin-contestant-history">
        <h2 id="{uid}-history">{t('adminApp.contestants.summary.history')}</h2>
        <ContestantHistory history={contestant.summary.history} entityType={entity.entityType} />
      </section>
    {/if}
  </div>
</AdminPage>
