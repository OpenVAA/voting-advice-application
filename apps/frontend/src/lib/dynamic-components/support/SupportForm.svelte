<!--
@component The support form: a category, a message, an optional reply address and the details sent with them, filed as a support ticket of the page's project. It answers with the ticket's reference, and it never loses what the user wrote: the draft is kept per project in the tab's session storage until a ticket is filed, and when filing fails, times out or is refused the text stays editable, Retry files again, and a `SendFallback` offers Copy and an email to the published contact. An unchanged request is filed again with the same client token, so it files one ticket; a changed one gets a new token, so the change is never dropped. The draft keeps the reply address only when the user changed or removed it, never the prefilled one.

It needs no app settings and no data: without settings it writes to the static `admin.email`, and when the page's data does not say which project the page has, it files for the project the server wrote on `<body data-project-id>`. A `projectId` of `null` in the page's data means the page has no project, whatever the body says. With no project it says it cannot file and offers the email at once.

### Dynamic component

Accesses `AppContext` (the app, the locale, the contact, tracking and `fileSupportTicket`).

### Properties

- `errorStatus`: The status of the error page the form is on. Sent in the context.
- `failure`: The screen the form was opened from. Sent in the context.
- `entity`: The entity the request is about, sent as given. Default: none
- `replyEmail`: An address to prefill the reply field with. Default: the signed-in user's address, when the page knows it
- `onClose`: Called when the user presses Close in the dialog variant.
- `variant`: `'dialog'`, with a Close button, or `'inline'`. Default: `'dialog'`
- Any valid attributes of a `<form>` element.

### Accessibility

The category is a select named by its visible label; the message has a visible label, a limit of 4,000 characters and a counter; Send stays reachable while the message is blank and says why. The honeypot field is out of the tab order and hidden from assistive technology. While a request is being sent, the message and reply fields are read-only and a visually hidden status region says so and takes focus. The reference is shown in a status region that takes focus; a failure is shown in an alert that takes focus.

### Tracking events

- `support_error`: A request could not be filed. Contains the `reason` only. A filed request sends no event, so that the time of an ordinary ticket matches no event of a visit.

### Usage

```tsx
<SupportForm errorStatus={page.status} variant="inline" />
<SupportForm failure="read-failure" onClose={close} />
```
-->

<script lang="ts">
  import {
    staticSettings,
    SUPPORT_MESSAGE_MAX_LENGTH,
    SUPPORT_REPLY_EMAIL_MAX_LENGTH,
    SUPPORT_TICKET_CATEGORIES
  } from '@openvaa/app-shared';
  import { tick, untrack } from 'svelte';
  import { recentClientErrors } from '#lib/clientErrors/reporter.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { CountedTextarea, Input } from '#lib/components/input/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { Select } from '#lib/components/select/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { SendFallback } from '#lib/dynamic-components/sendFallback/index.ts';
  import { collectSupportContext } from '#lib/support/collectContext.ts';
  import { CATEGORY_KEYS, CONTEXT_KEYS } from '#lib/support/labels.ts';
  import {
    clearSupportDraft,
    newSupportDraft,
    readSupportDraft,
    writeSupportDraft
  } from '#lib/support/supportDraft.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { isCanonicalUuid } from '#lib/utils/uuid.ts';
  import { readSelectionCookie, selectionInForce } from '#lib/voterFlow/selectionCookie.ts';
  import { version } from '$app/env';
  import { page } from '$app/state';
  import type { SupportTicketCategory, SupportTicketContext } from '@openvaa/app-shared';
  import type { FileTicketOutcome } from '#lib/api/base/supportWriter.type.ts';
  import type { SupportDraft } from '#lib/support/supportDraft.ts';
  import type { SupportFormProps, SupportFormState } from './SupportForm.type';

  let {
    errorStatus,
    failure,
    entity,
    replyEmail: replyEmailPrefill,
    onClose,
    variant = 'dialog',
    ...restProps
  }: SupportFormProps = $props();

  /** The milliseconds a filing may take before the writer aborts it. */
  const FILE_TIMEOUT_MS = 8000;

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { fileSupportTicket, t, track } = ctx;
  const id = $props.id();

  // The contact is read off the context each time: appSettings is a reactive accessor, and it is absent on a page whose settings could not be read.
  const contact = $derived(ctx.appSettings?.admin?.email || staticSettings.admin.email);

  ////////////////////////////////////////////////////////////////////
  // The project and the draft
  ////////////////////////////////////////////////////////////////////

  const projectId = $derived(page.data?.projectId === undefined ? bodyProjectId() : page.data.projectId);

  // Starts from the choice made in the server-rendered select, which the binding of the select would otherwise empty.
  let category = $state<SupportTicketCategory | undefined>(categoryInDocument());
  let message = $state('');
  let replyEmail = $state('');
  let clientToken = $state('');
  let startedAt = $state(0);
  let attempted = $state<SupportDraft['attempted']>(undefined);
  let trap = $state('');
  let formState = $state<SupportFormState>({ status: 'default' });
  let messageElement: HTMLTextAreaElement | undefined = $state();
  let statusElement: HTMLParagraphElement | undefined = $state();
  let referenceElement: HTMLParagraphElement | undefined = $state();

  /** Counts the filings, so that the answer to one the form no longer waits for changes nothing. */
  let attempt = 0;
  /** The project whose draft the fields hold. */
  let draftProject: string | null | undefined = undefined;
  /** The address the reply field is prefilled with, which the draft does not keep. */
  let prefilledReplyEmail = '';

  $effect(() => {
    const project = projectId;
    untrack(() => {
      if (project === draftProject) return;
      // On the first run the fields hold what was typed before the page's script ran.
      const typed = draftProject === undefined ? { category, message, replyEmail } : undefined;
      draftProject = project;
      const draft = project ? readSupportDraft(project) : newSupportDraft();
      category = draft.category ?? typed?.category;
      message = draft.message || typed?.message || '';
      prefilledReplyEmail = replyEmailPrefill || page.data?.user?.email || '';
      replyEmail = draft.replyEmail ?? (typed?.replyEmail || prefilledReplyEmail);
      clientToken = draft.clientToken;
      // Text typed before the script ran was begun no earlier than the page; counting from now would let a quick send pass for a bot's.
      startedAt = !draft.message && typed?.message ? Math.round(performance.timeOrigin) : draft.startedAt;
      attempted = draft.attempted;
    });
  });

  $effect(() => {
    const draft = {
      category,
      message,
      replyEmail: replyEmail === prefilledReplyEmail ? undefined : replyEmail,
      clientToken,
      startedAt,
      attempted
    };
    if (formState.status === 'sent' || !clientToken) return;
    untrack(() => {
      if (draftProject) writeSupportDraft(draftProject, draft);
    });
  });

  $effect(() => () => {
    attempt++;
  });

  ////////////////////////////////////////////////////////////////////
  // The context the form sends
  ////////////////////////////////////////////////////////////////////

  const context: SupportTicketContext = $derived.by(() => {
    const selection = selectionInForce(page.url, readSelectionCookie());
    const session = page.data?.session;
    return collectSupportContext(
      { errorStatus, failure },
      {
        appType: ctx.appType?.current,
        routeId: page.route.id,
        locale: ctx.locale,
        build: version,
        appVersion: String(staticSettings.appVersion.version),
        viewport: typeof window === 'undefined' ? undefined : { width: window.innerWidth, height: window.innerHeight },
        now: new Date(),
        electionIds: [...selection.electionId],
        constituencyIds: [...selection.constituencyId],
        signedIn: session === undefined ? undefined : !!session,
        hasPassword: page.data?.user?.passwordSet,
        clientErrors: recentClientErrors()
      }
    );
  });

  /** The few context values the fallback email carries after the message. */
  const emailContext = $derived({
    app: context.app,
    route_id: context.route_id,
    locale: context.locale,
    build: context.build,
    client_time: context.client_time
  });

  ////////////////////////////////////////////////////////////////////
  // Filing
  ////////////////////////////////////////////////////////////////////

  const blank = $derived(message.trim() === '');
  const emailSubject = $derived(t('support.emailSubject', { appName: t('dynamic.appName') }));

  /**
   * File the ticket. The first filing of a request, and one changed since it was last sent, gets a new client token, because the server answers a known token with the first ticket. An unchanged retry keeps the token, so it files at most one ticket.
   */
  async function file(): Promise<void> {
    const project = projectId;
    if (!project || blank || formState.status === 'sending') return;
    const request: NonNullable<SupportDraft['attempted']> = {
      category: category ?? 'other',
      message,
      replyEmail: replyEmail.trim()
    };
    if (
      !attempted ||
      attempted.category !== request.category ||
      attempted.message !== request.message ||
      attempted.replyEmail !== request.replyEmail
    )
      clientToken = crypto.randomUUID();
    attempted = request;
    formState = { status: 'sending' };
    // The pressed button is natively disabled while loading, which would drop the focus.
    statusElement?.focus();
    const current = ++attempt;
    let outcome: FileTicketOutcome;
    try {
      outcome = await fileSupportTicket(project, {
        clientToken,
        category: request.category,
        message: request.message,
        replyEmail: request.replyEmail || undefined,
        entity,
        context,
        trap,
        fillMs: Date.now() - startedAt,
        timeoutMs: FILE_TIMEOUT_MS
      });
    } catch {
      outcome = { type: 'failure' };
    }
    if (current !== attempt) return;
    if (outcome.type === 'filed') {
      formState = { status: 'sent', reference: outcome.reference };
      clearSupportDraft(project);
      await tick();
      referenceElement?.focus();
      return;
    }
    const reason =
      outcome.type === 'throttled' || outcome.type === 'archived' || outcome.type === 'timeout'
        ? outcome.type
        : 'failure';
    formState = { status: 'error', reason };
    track('support_error', { reason });
  }

  /**
   * Handle a submission of the form: never navigate.
   */
  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    file();
  }

  /**
   * The text of a context value in the details list.
   * @param value - The value.
   */
  function formatValue(value: unknown): string {
    if (typeof value === 'boolean') return value ? t('support.details.yes') : t('support.details.no');
    if (Array.isArray(value))
      return value
        .map((item) =>
          typeof item === 'object' && item !== null ? (item as { error: { type: string } }).error.type : String(item)
        )
        .join(', ');
    return String(value);
  }

  /**
   * The value as a category, or `undefined` when it is none.
   * @param value - The value of the select.
   */
  function asCategory(value: string | undefined): SupportTicketCategory | undefined {
    return SUPPORT_TICKET_CATEGORIES.find((c) => c === value);
  }

  /**
   * The category chosen in the server-rendered form before the page's script ran.
   */
  function categoryInDocument(): SupportTicketCategory | undefined {
    if (typeof document === 'undefined') return undefined;
    const select = document.getElementById(`${id}-category`);
    return select instanceof HTMLSelectElement ? asCategory(select.value) : undefined;
  }

  /**
   * The project written on the document's body, when it is a canonical uuid.
   */
  function bodyProjectId(): string | null {
    if (typeof document === 'undefined') return null;
    const value = document.body?.dataset.projectId ?? '';
    return isCanonicalUuid(value) ? value : null;
  }
</script>

<form data-testid="support-form" {onsubmit} {...concatClass(restProps, 'grid gap-lg')}>
  {#if formState.status === 'sent'}
    <p
      bind:this={referenceElement}
      role="status"
      tabindex="-1"
      class="text-center font-bold"
      data-testid="support-reference">
      {t('support.sent', { reference: formState.reference })}
    </p>
    {#if variant === 'dialog'}
      <Button type="button" variant="main" icon={null} onclick={() => onClose?.()} text={t('support.close')} />
    {/if}
  {:else}
    <p class="mb-0">{t('support.intro')}</p>

    <div class="grid">
      <label id="{id}-category-label" for="{id}-category" class={labelClass}>{t('support.category.legend')}</label>
      <Select
        id="{id}-category"
        aria-labelledby="{id}-category-label"
        placeholder={t('components.select.placeholder')}
        options={SUPPORT_TICKET_CATEGORIES.map((value) => ({ id: value, label: t(CATEGORY_KEYS[value]) }))}
        bind:selected={() => category ?? '', (value) => (category = asCategory(value))}
        autoSelectSingle={false}
        class="max-w-none"
        data-testid="support-category" />
    </div>

    <CountedTextarea
      bind:element={messageElement}
      bind:value={message}
      id="{id}-message"
      label={t('support.message.label')}
      maxlength={SUPPORT_MESSAGE_MAX_LENGTH}
      counterText={(remaining) => t('support.message.counter', { remaining })}
      readonly={formState.status === 'sending'}
      data-testid="support-message"
      class="min-h-[8rem] resize-y" />

    <Input
      type="email"
      validate={false}
      commitOn="input"
      bind:value={replyEmail}
      id="{id}-reply"
      label={t('support.replyEmail.label')}
      info={t('support.replyEmail.hint')}
      autocomplete="email"
      maxlength={SUPPORT_REPLY_EMAIL_MAX_LENGTH}
      readonly={formState.status === 'sending'}
      data-testid="support-reply-email" />

    <div aria-hidden="true" class="pointer-events-none sr-only">
      <input bind:value={trap} name="website" type="text" tabindex="-1" autocomplete="off" />
    </div>

    <details data-testid="support-details" class="bg-base-200 px-md py-sm rounded-md">
      <summary class="cursor-pointer font-bold">{t('support.details.heading')}</summary>
      <p class="small-info mt-sm">{t('support.details.intro')}</p>
      <dl class="gap-x-md gap-y-xs grid grid-cols-[auto_1fr]">
        {#each Object.entries(context) as Array<[keyof SupportTicketContext, unknown]> as [key, value] (key)}
          <dt class="font-bold">{t(CONTEXT_KEYS[key])}</dt>
          <dd class="m-0 wrap-anywhere" data-context-key={key}>{formatValue(value)}</dd>
        {/each}
      </dl>
    </details>

    {#if !projectId || formState.status === 'error'}
      <div data-testid="support-error">
        <SendFallback
          message={projectId && formState.status === 'error'
            ? t(`support.error.${formState.reason}`)
            : t('support.error.noProject')}
          text={message}
          to={contact}
          subject={emailSubject}
          context={emailContext}
          textField={messageElement}
          focusOnMount={!!projectId} />
      </div>
    {/if}

    <p bind:this={statusElement} role="status" tabindex="-1" class="sr-only" data-testid="support-status">
      {formState.status === 'sending' ? t('support.sending') : ''}
    </p>

    <div class="flex w-full flex-col items-center">
      {#if blank && projectId}
        <p id="{id}-required" class="small-info mb-sm">{t('support.message.required')}</p>
      {/if}
      <Button
        type="submit"
        variant="main"
        loading={formState.status === 'sending'}
        loadingText={t('support.sending')}
        disabled={!projectId || blank}
        disabledReasonId={projectId && blank ? `${id}-required` : undefined}
        onDisabledPress={() => messageElement?.focus()}
        text={formState.status === 'error' ? t('support.retry') : t('support.send')}
        data-testid={formState.status === 'error' ? 'support-retry' : 'support-submit'} />
      {#if variant === 'dialog'}
        <Button type="button" color="warning" onclick={() => onClose?.()} text={t('support.close')} />
      {/if}
    </div>
  {/if}
</form>
