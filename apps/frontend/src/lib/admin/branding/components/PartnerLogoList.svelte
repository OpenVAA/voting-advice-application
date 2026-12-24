<!--@component

# Partner logo list

The branding editor's partner logos, in their order: each entry with its light and dark preview, its alt text in the current locale (or a note that it has none) and its link, and Edit, Move up, Move down and Remove. Add a partner logo opens an empty form after the list.

- Edit swaps the entry for its `PartnerLogoForm`; only one form is open at a time, and Cancel closes it and returns focus to the button that opened it.
- Move up is absent on the first entry and Move down on the last. Each move posts its own form to `movePartnerLogo`; each Remove asks first, inline, and posts its own form to `removePartnerLogo`.
- Add is disabled at `max` entries, described by a visible note saying so.
- While `blockedReasonId` is given, every control that writes stays in the Tab order, blocked and described by that box.

### Properties

- `entries`: the stored partner logos, in their order.
- `version`: the settings row's version, posted as `expectedVersion`.
- `submitting`: the form being submitted, as the page names it.
- `blockedReasonId`: the id of the box saying why the partner logos cannot be saved.
- `submit`: the enhance callback of every form.
- `statusOf`: the outcome of the latest save or action of a partner logo, by its id or `new`, shown in its open form or under its buttons. The caller announces it.
- `issuesOf`: the validation issues of the latest refused save of a partner logo, by its id or `new`, shown in its open form.
- `formAttachment`: an attachment of the open form's `<fieldset>`.
- `max`: the most partner logos a project may have.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<PartnerLogoList entries={data.partnerLogos} version={data.version} {submitting} {submit} max={PARTNER_LOGOS_MAX} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import PartnerLogoForm from './PartnerLogoForm.svelte';
  import type { PartnerLogoListProps } from './PartnerLogoList.type';

  /** The new entry's key among the open forms. */
  const NEW = 'new';

  let {
    entries,
    version,
    submitting,
    blockedReasonId,
    submit,
    statusOf,
    issuesOf,
    formAttachment,
    max,
    ...restProps
  }: PartnerLogoListProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const limitId = `${uid}-limit`;

  /** The entry whose form is open, `NEW` for the new entry's, or `null`. */
  let editing = $state<string | null>(null);
  let root = $state<HTMLElement | undefined>();
  let removeForms: Record<string, HTMLFormElement | undefined> = $state({});

  const atLimit = $derived(entries.length >= max);

  function altOf(alt: Record<string, string> | null): string {
    return alt?.[ctx.locale] ?? '';
  }

  /** Focus the first element of the list that matches the selector. */
  function focusIn(selector: string): void {
    root?.querySelector<HTMLElement>(selector)?.focus();
  }

  async function open(key: string): Promise<void> {
    editing = key;
    await tick();
    focusIn(`[data-partner-form="${key}"]`);
  }

  async function close(): Promise<void> {
    const key = editing;
    editing = null;
    await tick();
    focusIn(
      key === NEW
        ? '[data-testid="branding-partner-logo-add"]'
        : `[data-partner-id="${key}"] [data-testid="branding-partner-logo-edit"]`
    );
  }
</script>

{#snippet moveForm(id: string, direction: 'up' | 'down', position: number)}
  <form
    method="POST"
    action="?/movePartnerLogo"
    use:enhance={submit}
    aria-busy={submitting === `movePartnerLogo:${id}` || undefined}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="direction" value={direction} />
    <input type="hidden" name="expectedVersion" value={version ?? ''} />
    <Button
      type="submit"
      variant="secondary"
      icon={direction === 'up' ? 'moveUp' : 'moveDown'}
      text={t(
        direction === 'up' ? 'adminApp.branding.partnerLogos.moveUp' : 'adminApp.branding.partnerLogos.moveDown',
        { position }
      )}
      loading={submitting === `movePartnerLogo:${id}`}
      disabled={!!blockedReasonId}
      disabledReasonId={blockedReasonId}
      class="w-auto max-w-full"
      data-testid="branding-partner-logo-{direction}" />
  </form>
{/snippet}

<div {...concatClass(restProps, 'gap-lg flex flex-col')} bind:this={root}>
  {#if entries.length === 0}
    <p class="text-secondary" data-testid="branding-partner-logos-empty">
      {t('adminApp.branding.partnerLogos.empty')}
    </p>
  {:else}
    <ol class="gap-lg flex flex-col" data-testid="branding-partner-logos-list">
      {#each entries as entry, index (entry.id)}
        {@const position = index + 1}
        {@const alt = altOf(entry.alt)}
        {@const status = statusOf?.(entry.id)}
        <li class="gap-md flex flex-col" data-testid="branding-partner-logo" data-partner-id={entry.id}>
          {#if editing === entry.id}
            <PartnerLogoForm
              {entry}
              {position}
              {version}
              pending={submitting === `savePartnerLogo:${entry.id}`}
              {blockedReasonId}
              {submit}
              {status}
              issues={issuesOf?.(entry.id)}
              onCancel={close}
              tabindex={-1}
              data-partner-form={entry.id}
              {@attach formAttachment} />
          {:else}
            <h3 class="font-bold">{t('adminApp.branding.partnerLogos.entry', { position })}</h3>
            <div class="gap-md flex flex-wrap items-center">
              <div class="p-md rounded-lg" data-theme="light">
                <img src={entry.url} {alt} class="h-48 max-w-[12rem] object-contain" />
              </div>
              {#if entry.urlDark}
                <!-- The dark preview repeats the light one's content, so it is not announced again. -->
                <div class="p-md rounded-lg" data-theme="dark">
                  <img src={entry.urlDark} alt="" class="h-48 max-w-[12rem] object-contain" />
                </div>
              {/if}
            </div>
            {#if !alt}
              <p class="text-secondary text-sm">{t('adminApp.branding.partnerLogos.noAlt')}</p>
            {/if}
            {#if entry.href}
              <p class="text-sm break-all">{entry.href}</p>
            {/if}
            <div class="gap-sm flex flex-wrap items-start">
              <Button
                type="button"
                variant="secondary"
                icon="create"
                text={t('adminApp.branding.partnerLogos.edit', { position })}
                onclick={() => open(entry.id)}
                class="w-auto max-w-full"
                data-testid="branding-partner-logo-edit" />
              {#if index > 0}
                {@render moveForm(entry.id, 'up', position)}
              {/if}
              {#if index < entries.length - 1}
                {@render moveForm(entry.id, 'down', position)}
              {/if}
              <ButtonWithConfirmation
                variant="secondary"
                color="warning"
                icon="trash"
                text={t('adminApp.branding.partnerLogos.remove', { position })}
                modalTitle={t('adminApp.branding.partnerLogos.removeConfirm', { position })}
                confirmLabel={t('adminApp.branding.partnerLogos.removeConfirmLabel')}
                disabled={!!blockedReasonId}
                disabledReasonId={blockedReasonId}
                onConfirm={() => removeForms[entry.id]?.requestSubmit()}
                class="w-auto max-w-full"
                data-testid="branding-partner-logo-remove" />
              <!-- The form holds no button: the confirmation outside it submits it. -->
              <form
                method="POST"
                action="?/removePartnerLogo"
                use:enhance={submit}
                bind:this={removeForms[entry.id]}
                class="hidden">
                <input type="hidden" name="id" value={entry.id} />
                <input type="hidden" name="expectedVersion" value={version ?? ''} />
              </form>
            </div>
            {#if status}
              <StatusBanner
                mode="static"
                dismissible
                tone={status.tone ?? 'success'}
                message={status.message}
                dismissKey={status.key ?? status}
                focusAfterDismiss={() =>
                  root?.querySelector<HTMLElement>(
                    `[data-partner-id="${entry.id}"] [data-testid="branding-partner-logo-edit"]`
                  )}
                data-testid="branding-partner-logo-status" />
            {/if}
          {/if}
        </li>
      {/each}
    </ol>
  {/if}

  {#if editing === NEW}
    <PartnerLogoForm
      position={entries.length + 1}
      {version}
      pending={submitting === `savePartnerLogo:${NEW}`}
      {blockedReasonId}
      {submit}
      status={statusOf?.(NEW)}
      issues={issuesOf?.(NEW)}
      onCancel={close}
      tabindex={-1}
      data-partner-form={NEW}
      {@attach formAttachment} />
  {:else}
    <div class="gap-sm flex flex-col items-start">
      <Button
        type="button"
        variant="secondary"
        icon="addToList"
        text={t('adminApp.branding.partnerLogos.add')}
        disabled={atLimit}
        disabledReasonId={atLimit ? limitId : undefined}
        onclick={() => open(NEW)}
        class="w-auto max-w-full"
        data-testid="branding-partner-logo-add" />
      {#if atLimit}
        <p id={limitId} class="text-secondary text-sm" data-testid="branding-partner-logo-limit">
          {t('adminApp.branding.partnerLogos.limitReached', { max })}
        </p>
      {/if}
    </div>
  {/if}
</div>
