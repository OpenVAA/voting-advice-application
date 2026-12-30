<!--@component

# Admin app reset password page

Lets a signed-in user set a new password, through the shared `PasswordResetScreen`. A mailed password-recovery link the Admin App asked for lands its user here.

- The page's server load decides whether it is shown: a visitor with no session is redirected to the Admin App's login page before any of it is rendered. It asks for no current password.
- A saved password leaves the user signed in and leads to the Admin home, with the loads rerun, where the Admin App's own gate decides whether the user may use it. On a page with no project the home's address names the page's language, so the project it leads into opens in it. A failed save is reported as an alert, and the form stays with what was typed.

## Data

- `secondFactorNeeded`: Whether the account's second factor is asked for before the form, from the page's server load.
- `email`: The address of the signed-in user, from the page's server load.

-->

<script lang="ts">
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { PasswordResetScreen } from '#lib/dynamic-components/accountScreens/index.ts';
  import { prefixedHref } from '#lib/i18n/routing.ts';
  import { page } from '$app/state';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const adminCtx = getAdminContext();
  const { getRoute, setPassword, t } = adminCtx;
  const { pageStyles } = getLayoutContext();

  pageStyles.use({ drawer: { background: 'bg-base-300' } });

  const adminHome = $derived(getRoute.current('AdminAppHome'));
  const homeHref = $derived(page.data.projectId === null ? prefixedHref(adminHome, adminCtx.locale) : adminHome);
</script>

<PasswordResetScreen
  appName={t('adminApp.login.appSubtitle')}
  email={data.email}
  secondFactorNeeded={data.secondFactorNeeded}
  {setPassword}
  {homeHref}
  testId="admin-password-reset" />
