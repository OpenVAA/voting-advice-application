<!--@component

# Admin App start page

Where an administrator of an account that has no project creates the first one, on the central host.

- The form asks for the account when there are several, the project's name, its subdomain when the deployment has a zone for them, suggested from the name and checked while typing, and its default language. The project is created closed to voters.
- A refusal is shown beside the field it is about, which takes focus, or in the banner above the form.
- With no account to create a project in, the page says why and whom to contact, and shows no form.
- A creation leaves by a full load, so that the contexts of the project's pages start with its languages.

## Data

- `accounts`: The accounts a project may be created in.
- `blocked`: Why there is no such account, `null` when there is one.
- `tenantZone`: The zone subdomains lie under, `null` when the deployment has none.
- `form.reason`: Why the project was not created, absent when it failed.
- `form.values`: What was typed, which the form keeps.
-->

<script lang="ts">
  import { staticSettings } from '@openvaa/app-shared';
  import { tick, untrack } from 'svelte';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { SubdomainField } from '#lib/admin/components/subdomainField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { leaveByFullLoad } from '#lib/components/preventNavigation/navigationGuards.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getLocale, locales } from '#lib/i18n/index.ts';
  import { enhance } from '$app/forms';
  import type { TranslationKey } from '#types/index.ts';
  import type { StartRefusal } from './+page.server';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const { t } = getAdminContext();
  const { pageStyles } = getLayoutContext();

  /** The text of each refusal and the field that shows it; the banner shows one without a field. */
  const REFUSALS: Record<StartRefusal, { key: TranslationKey; field?: 'name' | 'subdomain' }> = {
    'blank-name': { key: 'adminApp.start.refusals.blank-name', field: 'name' },
    'invalid-label': { key: 'adminApp.common.subdomain.invalid-label', field: 'subdomain' },
    'reserved-label': { key: 'adminApp.common.subdomain.reserved-label', field: 'subdomain' },
    'host-taken': { key: 'adminApp.common.subdomain.host-taken', field: 'subdomain' },
    forbidden: { key: 'adminApp.start.refusals.forbidden' },
    'project-limit': { key: 'adminApp.start.refusals.project-limit' }
  };

  const contact = staticSettings.admin.email;

  let submitting = $state(false);
  let accountId = $state(
    untrack(() => (data.accounts.find(({ id }) => id === form?.values?.accountId) ?? data.accounts[0])?.id ?? '')
  );
  let name = $state(untrack(() => form?.values?.name ?? ''));
  let subdomain = $state(untrack(() => form?.values?.subdomain ?? ''));

  const reason = $derived(form?.reason);
  const refusal = $derived(reason && REFUSALS[reason]);
  const bannerMessage = $derived.by(() => {
    if (!form || refusal?.field) return '';
    return t(refusal ? refusal.key : 'error.general');
  });

  function errorOf(field: 'name' | 'subdomain'): string | undefined {
    if (refusal?.field !== field) return undefined;
    return t(refusal.key, { host: `${form?.values?.subdomain.toLowerCase()}.${data.tenantZone}` });
  }

  pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

{#if data.blocked}
  <AdminPage title={t('adminApp.start.noneTitle')} data-testid="admin-start">
    <EmptyState message={t(`adminApp.start.none.${data.blocked}`)}>
      {#snippet action()}
        <p>{t('adminApp.common.suspended.contact')} <a class="link" href="mailto:{contact}">{contact}</a></p>
      {/snippet}
    </EmptyState>
  </AdminPage>
{:else}
  <AdminPage title={t('adminApp.start.title')} data-testid="admin-start">
    {#snippet ingress()}
      <p>{t('adminApp.start.intro')}</p>
    {/snippet}
    <StatusBanner mode="alert" tone="error" message={bannerMessage} data-testid="admin-start-error" />
    <form
      method="POST"
      action="?/create"
      class="gap-md mx-auto flex w-full max-w-xl flex-col items-start"
      use:enhance={({ formElement }) => {
        submitting = true;
        return async ({ result, update }) => {
          if (result.type === 'redirect') return leaveByFullLoad(result.location);
          await update({ reset: false });
          submitting = false;
          await tick();
          formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        };
      }}>
      {#if data.accounts.length > 1}
        <FormField
          type="select"
          name="account"
          label={t('adminApp.start.account')}
          bind:value={accountId}
          required
          data-testid="admin-start-account">
          {#each data.accounts as { id, name } (id)}
            <option value={id}>{name}</option>
          {/each}
        </FormField>
      {:else}
        <input type="hidden" name="account" value={data.accounts[0].id} />
      {/if}
      <FormField
        type="text"
        name="name"
        label={t('adminApp.start.name')}
        hint={t('adminApp.start.nameHint')}
        bind:value={name}
        error={errorOf('name')}
        required
        data-testid="admin-start-name" />
      {#if data.tenantZone}
        <SubdomainField
          zone={data.tenantZone}
          checkAction="checkSubdomain"
          checkFields={{ account: accountId }}
          suggestFrom={name}
          bind:value={subdomain}
          error={errorOf('subdomain')}
          refusedValue={form?.values?.subdomain}
          data-testid="admin-start-subdomain" />
      {/if}
      <FormField
        type="select"
        name="defaultLocale"
        label={t('adminApp.start.defaultLocale')}
        hint={t('adminApp.start.defaultLocaleHint')}
        value={form?.values?.defaultLocale ?? getLocale()}
        required
        data-testid="admin-start-default-locale">
        {#each locales as locale (locale)}
          <option value={locale}>{t(`lang.${locale}`)}</option>
        {/each}
      </FormField>
      <p class="small-info">
        {t('adminApp.start.otherLanguage')} <a class="link" href="mailto:{contact}">{contact}</a>
      </p>
      <Button
        type="submit"
        variant="main"
        loading={submitting}
        text={t('adminApp.start.create')}
        data-testid="admin-start-create" />
    </form>
  </AdminPage>
{/if}
