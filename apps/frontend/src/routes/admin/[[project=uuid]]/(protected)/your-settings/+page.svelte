<!--@component

# Your settings

The signed-in administrator's own settings: the address, the password, the two-step sign-in and the deletion of the account. The address, the password and the deletion are the `UserSettings` component the Contestant App shares. The page belongs to the user and not to a project, so it is also served to a request that names none.

A deleted account is signed out. The last administrator of an account, of a project or of the deployment is refused, and told to add another first.
-->

<script lang="ts">
  import { SecondFactorSettings } from '#lib/admin/account/components/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { UserSettings } from '#lib/dynamic-components/userSettings/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const { deleteAccount, logout, setPassword, t, track } = getAdminContext();

  const texts = $derived({
    emailInfo: t('adminApp.userSettings.emailInfo'),
    mailLanguage: t('adminApp.common.mailLanguage'),
    password: {
      update: t('adminApp.userSettings.password.update'),
      current: t('adminApp.userSettings.password.current'),
      currentInfo: t('adminApp.userSettings.password.currentInfo'),
      currentRequired: t('adminApp.userSettings.password.currentRequired'),
      currentWrong: t('adminApp.userSettings.password.currentWrong'),
      updated: t('adminApp.userSettings.password.updated')
    },
    deleteAccount: {
      title: t('adminApp.userSettings.deleteAccount.title'),
      info: t('adminApp.userSettings.deleteAccount.info'),
      start: t('adminApp.userSettings.deleteAccount.start'),
      confirm: t('adminApp.userSettings.deleteAccount.confirm'),
      refused: t('adminApp.userSettings.deleteAccount.refused'),
      error: t('adminApp.userSettings.deleteAccount.error')
    }
  });

  async function handleDeleted(): Promise<void> {
    track('adminAccount_deleted');
    // The account is gone, so the sign-out's request may fail: the page leaves for the login either way.
    await logout().catch(() => undefined);
  }
</script>

{#snippet twoStep()}
  <SecondFactorSettings state={data.secondFactor} headingId="two-step" />
{/snippet}

<AdminPage title={t('adminApp.userSettings.title')} icon="profile" data-testid="admin-your-settings">
  {#snippet ingress()}
    <p>{t('adminApp.userSettings.intro')}</p>
  {/snippet}

  <UserSettings
    {texts}
    email={data.email ?? undefined}
    username={data.email ?? undefined}
    secondFactorNeeded={data.secondFactorNeeded}
    onSecondFactorGiven={refreshAll}
    {setPassword}
    {deleteAccount}
    onDeleted={handleDeleted}
    sections={twoStep} />
</AdminPage>
