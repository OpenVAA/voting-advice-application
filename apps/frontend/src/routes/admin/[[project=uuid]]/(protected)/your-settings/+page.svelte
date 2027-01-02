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
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const { logout, t, track } = getAdminContext();

  const texts = $derived({
    emailInfo: t('adminApp.userSettings.emailInfo'),
    mailLanguage: t('adminApp.common.mailLanguage'),
    deleteAccountInfo: t('adminApp.userSettings.deleteAccount.info'),
    deleteAccountRefused: t('adminApp.userSettings.deleteAccount.refused')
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
    onDeleted={handleDeleted}
    sections={twoStep} />
</AdminPage>
