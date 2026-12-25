<!--@component

# Admin official nomination list

Compares the official list of an election's candidates with its nominations, and confirms, corrects and adds them from it.
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { OfficialList } from '#lib/admin/nominations/officialList/components/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { requirePageProjectId } from '#lib/contexts/utils/pageProject.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t } = ctx;

  const list = $derived(data.list);
  /** The election the select shows. */
  let electionId = $derived(list?.election.id);

  /** Go to an election's list, and put the select back when the page held the navigation. */
  async function openElection(id: string): Promise<void> {
    await goto(`?election=${id}`, { reset: false });
    electionId = list?.election.id;
  }
</script>

<AdminPage title={t('adminApp.officialList.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.officialList.intro')}</p>
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    {#if !data.mayConfirm}
      <p data-testid="admin-list-no-permission">{t('adminApp.officialList.noPermission')}</p>
    {:else if !list}
      <p data-testid="admin-list-no-election">{t('adminApp.officialList.noElection')}</p>
    {:else}
      {#if list.elections.length > 1}
        <FormField
          type="select"
          label={t('adminApp.officialList.election')}
          bind:value={electionId}
          onchange={(event) => void openElection(event.currentTarget.value)}
          data-testid="admin-list-election">
          {#each list.elections as { id, name } (id)}
            <option value={id}>{translate(name, ctx.locale) || '–'}</option>
          {/each}
        </FormField>
      {/if}
      {#key list.election.id}
        <OfficialList data={list} storageKey="adminApp-officialList-{requirePageProjectId()}" />
      {/key}
    {/if}
  </div>
</AdminPage>
