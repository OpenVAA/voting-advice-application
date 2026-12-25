<!--@component

# Admin text

One text of the apps, reworded in every language of the project. A text that the apps no longer have is shown as it is stored, and can only be removed. Each save and removal that lands sends `adminTexts_saved` with its `action`.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { TextForm } from '#lib/admin/texts/components/index.ts';
  import { localeName } from '#lib/admin/utils/localeNames.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { goto } from '$app/navigation';
  import type { TextReply } from '#lib/server/admin/textPages.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `t`, `getRoute` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, track } = ctx;

  const announcer = createLiveAnnouncer();

  let removeDialog = $state<ConfirmDialog | undefined>();

  const reply = $derived(form as TextReply | null);
  const listHref = $derived(getRoute.current('AdminAppTexts'));
  const storedTexts = $derived(
    data.text ? Object.entries(JSON.parse(data.text.version) as Record<string, string | null>) : []
  );

  $effect(() => {
    if (reply?.type !== 'saved') return;
    untrack(() => {
      track('adminTexts_saved', { action: 'save' });
      announcer.announce(t('adminApp.collections.editor.saved'));
    });
  });

  async function remove(): Promise<string | void> {
    const result = await postAction('removeUnused', { keys: JSON.stringify([data.text?.key]) });
    if (result?.type === 'redirect') {
      track('adminTexts_saved', { action: 'remove' });
      return goto(result.location);
    }
    return result?.type === 'failure' && result.status === 409
      ? t('adminApp.texts.unused.changed')
      : t('adminApp.collections.editor.writeFailed');
  }
</script>

<AdminPage title={t('adminApp.texts.editor.title')}>
  {#snippet ingress()}
    <p>
      <code class="break-all" data-testid="admin-text-key">{data.text?.key}</code>
    </p>
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <Button
      href={listHref}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.texts.title')}
      data-testid="admin-text-back" />
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-text-announcer">
      {announcer.message}
    </div>
    {#if data.text?.text}
      {#key data.text.version}
        <TextForm data={{ ...data.text, text: data.text.text }} form={reply} cancelHref={listHref} />
      {/key}
    {:else if data.text}
      <p>{t('adminApp.texts.unused.explanation')}</p>
      <dl class="gap-x-md grid grid-cols-[auto_1fr]" data-testid="admin-text-stored">
        {#each storedTexts as [code, text] (code)}
          <dt class="font-bold">{localeName(code, ctx.locale)}</dt>
          <dd lang={code}>{text}</dd>
        {/each}
      </dl>
      <Button
        type="button"
        icon="trash"
        iconPos="left"
        class="w-auto self-start"
        text={t('adminApp.texts.unused.remove')}
        onclick={() => removeDialog?.openModal()}
        data-testid="admin-text-remove" />
    {/if}
  </div>
</AdminPage>

<!-- bind: keep — removeDialog is a $state single ref; Remove opens it imperatively -->
<ConfirmDialog
  bind:this={removeDialog}
  title={t('adminApp.texts.unused.removeTitle', { count: 1 })}
  confirmLabel={t('adminApp.texts.unused.remove')}
  destructive
  onConfirm={remove}
  confirmTestId="admin-text-remove-confirm">
  <p>{t('adminApp.texts.unused.consequence')}</p>
</ConfirmDialog>
