<!--@component

# The programs that may act for an administrator

- With a program's request, asks whether the program may act for the user, says what it could then do and where the answer is sent, and offers Allow and Don't allow.
- Without one, lists the programs the user allows, each with a button that removes it.
- The program's name is text of its own choosing, so the page says so.
- The answer is an ordinary form post: its redirect leaves the site, which SvelteKit's enhanced forms do not follow.

-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const { getRoute, t } = getAdminContext();

  const formId = $props.id();
  const request = $derived(data.request);
  const removed = $derived(form && 'removed' in form ? form.removed : undefined);
</script>

{#if request?.type === 'request'}
  <MainContent title={t('adminApp.programs.request.title', { name: request.program.name })}>
    <p>{t('adminApp.programs.request.access')}</p>
    <p class="mt-md font-bold">{t('adminApp.programs.request.caution')}</p>
    <p class="mt-md break-all">{t('adminApp.programs.request.returnsTo', { address: request.returnsTo })}</p>
    <form id={formId} method="POST"></form>

    {#snippet primaryActions()}
      <Button
        type="submit"
        form={formId}
        formaction="{getRoute.current('AdminAppPrograms')}?/allow&authorization_id={encodeURIComponent(
          request.authorizationId
        )}"
        variant="main"
        text={t('adminApp.programs.request.allow')}
        data-testid="programs-allow" />
      <Button
        type="submit"
        form={formId}
        formaction="{getRoute.current('AdminAppPrograms')}?/deny&authorization_id={encodeURIComponent(
          request.authorizationId
        )}"
        text={t('adminApp.programs.request.deny')}
        data-testid="programs-deny" />
    {/snippet}
  </MainContent>
{:else if request}
  <MainContent title={t('adminApp.programs.list.title')}>
    <p data-testid="programs-gone">{t('adminApp.programs.request.gone')}</p>
    {#snippet primaryActions()}
      <Button href={getRoute.current('AdminAppPrograms')} text={t('adminApp.programs.list.title')} />
    {/snippet}
  </MainContent>
{:else}
  <MainContent title={t('adminApp.programs.list.title')}>
    <StatusBanner
      tone={removed ? 'success' : 'error'}
      message={removed === undefined
        ? ''
        : t(removed ? 'adminApp.programs.list.removed' : 'adminApp.programs.list.removeFailed')}
      dismissKey={form} />
    {#if !data.programs}
      <p>{t('adminApp.programs.list.failed')}</p>
    {:else if data.programs.length === 0}
      <p>{t('adminApp.programs.list.empty')}</p>
    {:else}
      <p>{t('adminApp.programs.list.intro')}</p>
      <ul class="mt-lg gap-md flex w-full flex-col" data-testid="programs-list">
        {#each data.programs as program (program.id)}
          <li class="gap-md flex flex-wrap items-center justify-between">
            <span class="font-bold break-all">{program.name}</span>
            <form method="POST" action="?/remove" use:enhance>
              <input type="hidden" name="id" value={program.id} />
              <Button type="submit" text={t('adminApp.programs.list.remove', { name: program.name })} color="warning" />
            </form>
          </li>
        {/each}
      </ul>
    {/if}
  </MainContent>
{/if}
