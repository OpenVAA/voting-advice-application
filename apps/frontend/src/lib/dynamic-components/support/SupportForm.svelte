<!--
@component The support form: a category, a message, an optional reply address and the details sent with them, filed as a support ticket of the page's project. It answers with the ticket's reference, and it never loses what the user wrote: the draft is kept per project in the tab's session storage until a ticket is filed, and when filing fails, times out or is refused the text stays editable, Retry files again, and a `SendFallback` offers Copy and an email to the published contact. An unchanged request is filed again with the same client token, so it files one ticket; a changed one gets a new token, so the change is never dropped. The draft keeps a reply address only when the user typed it, never the prefilled one.

It needs no app settings and no data: without settings it writes to the static `admin.email`, and when the page's data does not say which project the page has, it files for the project the server wrote on `<body data-project-id>`. A `projectId` of `null` in the page's data means the page has no project, whatever the body says. With no project it says it cannot file and offers the email at once.

### Dynamic component

Accesses `AppContext` (the app, the locale, the contact) and the support writer.

### Properties

- `errorStatus`: The status of the error page the form is on. Sent in the context.
- `failure`: The failing screen the form was opened from. Sent in the context.
- `entity`: The entity the request is about, sent as given. Default: none
- `replyEmail`: An address to prefill the reply field with. Default: the signed-in user's address, when the page knows it
- `onClose`: Called when the user presses Close in the dialog variant.
- `variant`: `'dialog'`, with a Close button, or `'inline'`. Default: `'dialog'`
- Any valid attributes of a `<form>` element.

### Accessibility

The category is a radio group named by its legend; the message has a visible label, a limit of 4,000 characters and a counter; Send stays reachable while the message is blank and says why. The honeypot field is out of the tab order and hidden from assistive technology. While a request is being sent, the message and reply fields are read-only and a visually hidden status region says so and takes focus. The reference is shown in a status region that takes focus; a failure is shown in an alert that takes focus.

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
  import { createSupportWriter } from '#lib/api/supportWriter.ts';
  import { recentClientErrors } from '#lib/clientErrors/reporter.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { SendFallback } from '#lib/dynamic-components/sendFallback/index.ts';
  import { parseParams } from '#lib/routes/parseParams.ts';
  import { collectSupportContext } from '#lib/support/collectContext.ts';
  import {
    clearSupportDraft,
    newSupportDraft,
    readSupportDraft,
    writeSupportDraft
  } from '#lib/support/supportDraft.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { isCanonicalUuid } from '#lib/utils/uuid.ts';
  import { version } from '$app/env';
  import { page } from '$app/state';
  import type { SupportTicketCategory, SupportTicketContext } from '@openvaa/app-shared';
  import type { FileTicketOutcome } from '#lib/api/supportWriter.ts';
  import type { SupportDraft } from '#lib/support/supportDraft.ts';
  import type { TranslationKey } from '#types/index.ts';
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

  /** The translation key of each category's label. */
  const CATEGORY_LABELS: Record<SupportTicketCategory, TranslationKey> = {
    'sign-in': 'support.category.signIn',
    registration: 'support.category.registration',
    profile: 'support.category.profile',
    nominations: 'support.category.nominations',
    results: 'support.category.results',
    'technical-error': 'support.category.technicalError',
    accessibility: 'support.category.accessibility',
    other: 'support.category.other'
  };

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { t, track } = ctx;
  const id = $props.id();

  // The contact is read off the context each time: appSettings is a reactive accessor, and it is absent on a page whose settings could not be read.
  const contact = $derived(ctx.appSettings?.admin?.email || staticSettings.admin.email);

  ////////////////////////////////////////////////////////////////////
  // The project and the draft
  ////////////////////////////////////////////////////////////////////

  const projectId = $derived(page.data?.projectId === undefined ? bodyProjectId() : page.data.projectId);

  let category = $state<SupportTicketCategory | undefined>(undefined);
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
      draftProject = project;
      const draft = project ? readSupportDraft(project) : newSupportDraft();
      category = draft.category;
      message = draft.message;
      prefilledReplyEmail = replyEmailPrefill || page.data?.user?.email || '';
      replyEmail = draft.replyEmail || prefilledReplyEmail;
      clientToken = draft.clientToken;
      startedAt = draft.startedAt;
      attempted = draft.attempted;
    });
  });

  $effect(() => {
    const draft = {
      category,
      message,
      replyEmail: replyEmail === prefilledReplyEmail ? '' : replyEmail,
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
    const params = parseParams({ url: page.url });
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
        electionIds: [params.electionId ?? []].flat(),
        constituencyIds: [params.constituencyId ?? []].flat(),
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
   * File the ticket with the draft's client token. An unchanged retry keeps the token, so it files at most one ticket; a request changed since it was last sent gets a new one, because the server answers a known token with the first ticket.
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
      attempted &&
      (attempted.category !== request.category ||
        attempted.message !== request.message ||
        attempted.replyEmail !== request.replyEmail)
    )
      clientToken = crypto.randomUUID();
    attempted = request;
    formState = { status: 'sending' };
    // The pressed button is natively disabled while loading, which would drop the focus.
    statusElement?.focus();
    const current = ++attempt;
    let outcome: FileTicketOutcome;
    try {
      outcome = await createSupportWriter({ fetch, browser: true, projectId: project }).fileTicket({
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
   * The translation key of a context key's label.
   * @param key - The context key, in snake case.
   */
  function keyLabel(key: string): TranslationKey {
    return `support.details.key.${key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())}` as TranslationKey;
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

    <RadioGroup
      legend={t('support.category.legend')}
      name="{id}-category"
      options={SUPPORT_TICKET_CATEGORIES.map((value) => ({ value, label: t(CATEGORY_LABELS[value]) }))}
      bind:selected={category}
      radioProps={(value) => ({ 'data-testid': `support-category-${value}` })} />

    <div class="gap-sm grid">
      <label for="{id}-message" class="font-bold">{t('support.message.label')}</label>
      <textarea
        bind:this={messageElement}
        bind:value={message}
        id="{id}-message"
        readonly={formState.status === 'sending'}
        maxlength={SUPPORT_MESSAGE_MAX_LENGTH}
        aria-describedby="{id}-counter"
        data-testid="support-message"
        class="textarea vaa-control-edge min-h-[8rem] w-full resize-y"></textarea>
      <p id="{id}-counter" class="text-secondary small-label mb-0 text-end">
        {t('support.message.counter', { remaining: SUPPORT_MESSAGE_MAX_LENGTH - message.length })}
      </p>
    </div>

    <div class="gap-sm grid">
      <label for="{id}-reply" class="font-bold">{t('support.replyEmail.label')}</label>
      <input
        bind:value={replyEmail}
        id="{id}-reply"
        type="email"
        autocomplete="email"
        readonly={formState.status === 'sending'}
        maxlength={SUPPORT_REPLY_EMAIL_MAX_LENGTH}
        aria-describedby="{id}-reply-hint"
        data-testid="support-reply-email"
        class="input vaa-control-edge w-full" />
      <p id="{id}-reply-hint" class="text-secondary small-label mb-0">{t('support.replyEmail.hint')}</p>
    </div>

    <div aria-hidden="true" class="pointer-events-none absolute -left-[10000px] h-px w-px overflow-hidden">
      <input bind:value={trap} name="website" type="text" tabindex="-1" autocomplete="off" />
    </div>

    <details data-testid="support-details" class="bg-base-200 px-md py-sm rounded-md">
      <summary class="cursor-pointer font-bold">{t('support.details.heading')}</summary>
      <p class="small-label mt-sm">{t('support.details.intro')}</p>
      <dl class="gap-x-md gap-y-xs grid grid-cols-[auto_1fr] break-all">
        {#each Object.entries(context) as [key, value] (key)}
          <dt class="font-bold">{t(keyLabel(key))}</dt>
          <dd class="m-0" data-context-key={key}>{formatValue(value)}</dd>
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
        <p id="{id}-required" class="small-label mb-sm">{t('support.message.required')}</p>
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
