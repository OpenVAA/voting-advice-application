<!--@component

# Contestant app login page

The Contestant App's entry screen. It offers the ways into the app and holds no fields of its own.

- "Sign in with email" leads to the sign-in screen. "Register" leads to the registration screen, and is rendered only when the settings list at least one registration mode. Both are links, so the screen is whole and works before the page's script has loaded.
- "Sign in with Bank ID" follows "Sign in with email" while the identity provider's mode is served for at least one entity type, as `identityProviderSignInOffered` answers: also while answers are locked and while no type allows the mode, because a sign-in creates nothing. It posts `{ intent: 'sign_in' }` to the authorize endpoint, under the page's locale, and on its answer the browser leaves for the provider; the callback then signs in the account the identity already has, or reports that it has none on the identity provider's error screen. It needs the page's script, so it is natively disabled until the page has mounted, and stays in its loading form until the page is left. Any failure to start leads to the error screen with `registration_failed`. A page restored from the browser's page cache, by Back from the provider, ends the loading form.
- The `/contestant` routes redirect here when there is no session, with the path that was asked for as `redirectTo`. The first entry carries that value on to the sign-in screen, whose server action validates it where it is consumed. This page does not navigate by it, show it or validate it, and "Register" carries nothing.
- A notice under the title says why a visitor was sent here, for the reasons `#contestant/utils/loginError` knows: the user was signed out because their account's information could not be read, a mailed link could not be used, a link that confirms a new address was opened after another account took that address, a logout count ran out with no one to cancel it, or the user logged out in another tab or window. The reason is read from `errorMessage`, else from the page's load, which answers the automatic logout when the request hook has just ended the session at a count's end. Any other value shows nothing, and no text from the address bar is rendered.
- While the notice is shown, the heading names it as its description, so a screen reader that lands on the heading after a navigation is given the sentence with it.
- While answers are locked the sentence that says so is shown, and nothing lists a registration mode, so there is no "Register". "Sign in with Bank ID" is still offered.
- The help page, which holds the support form, is the screen's way to support: it has no support button of its own.
- The project's partner logos follow the links, as on the Voter App's front page, when it has any.
- Uses the shaded frame. The hero is the project's contestant poster pair (the dark one by `prefers-color-scheme`) with its alt, or `/images/hero-contestant.png` when the project has none; the top bar shows the project's logo.

## Params

- `redirectTo`: The path to lead to after a sign-in, passed on to the sign-in screen unread.
- `errorMessage`: The `ContestantLoginError` to show the notice of.

## Data

- `signedOutReason`: The reason the page's load answers, shown when `errorMessage` holds none.

## Settings

- `contestantApp.servedEntityTypes`: The entity types the project serves and the registration modes of each, which decide the app's name in the heading, whether "Register" is offered, as `listedRegistrationModes` reads them, and whether "Sign in with Bank ID" is, as `identityProviderSignInOffered` reads them.
- `access.contestantEditing`: Whether the locked sentence is shown, which it is under `locked`. While it is, no registration mode is listed.
- `projectClosed`: Whether a link to the voter app is shown, which it is unless the project is closed for voters.

-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { getContestantAppName } from '#contestant/utils/contestantAppName.ts';
  import { getErrorTranslationKey } from '#contestant/utils/loginError.ts';
  import { OIDC_ERROR } from '#contestant/utils/oidcError.ts';
  import { identityProviderSignInOffered, listedRegistrationModes } from '#contestant/utils/registrationOffer.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { HeadingGroup } from '#lib/components/headingGroup/index.ts';
  import { PosterImage } from '#lib/components/posterImage/index.ts';
  import { leaveByFullLoad } from '#lib/components/preventNavigation/navigationGuards.ts';
  import { TextDivider } from '#lib/components/textDivider/index.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { Footer } from '#lib/dynamic-components/footer/index.ts';
  import { PartnerLogoStrip } from '#lib/dynamic-components/partnerLogoStrip/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Stable references are destructured. The settings, the customization and the answers lock are read as `contestantCtx.X` inside each tracking scope: see CLAUDE.md "Context Destructuring Rule".
  const contestantCtx = getContestantContext();
  const { getRoute, t } = contestantCtx;
  const contestantAppName = $derived(getContestantAppName({ appSettings: contestantCtx.appSettings, t }));
  const registerOffered = $derived(listedRegistrationModes(contestantCtx.appSettings).length > 0);
  const providerSignInOffered = $derived(identityProviderSignInOffered(contestantCtx.appSettings));
  const { pageStyles } = getLayoutContext();

  ////////////////////////////////////////////////////////////////////
  // The notice and the entries
  ////////////////////////////////////////////////////////////////////

  /** The id of the notice, which the heading names as its description. */
  const noticeId = $props.id();

  /** Why the visitor was sent here, and the sentence for it: the address bar's reason, else the load's. Unset for no reason and for a value that is not one of the known reasons. */
  const notice = $derived.by(() => {
    for (const reason of [page.url.searchParams.get('errorMessage'), data.signedOutReason]) {
      const key = getErrorTranslationKey(reason);
      if (key) return { reason, message: t(key) };
    }
    return undefined;
  });

  /** The sign-in screen's address, with the address bar's `redirectTo` passed on as it is when there is one. */
  const signInRoute = $derived.by(() => {
    const redirectTo = page.url.searchParams.get('redirectTo');
    return getRoute.current(redirectTo ? { route: 'ContestantAppLoginEmail', redirectTo } : 'ContestantAppLoginEmail');
  });

  ////////////////////////////////////////////////////////////////////
  // Signing in with the identity provider
  ////////////////////////////////////////////////////////////////////

  let mounted = $state(false);
  /** Whether the identity provider's flow has been started and the page is being left. */
  let leaving = $state(false);

  onMount(() => {
    mounted = true;
  });

  /**
   * Start the identity provider's flow to sign in. On the endpoint's answer the browser leaves for the provider, and the loading form is kept until it has. Every failure leads to the identity provider's error screen.
   */
  async function handleProviderSignIn(): Promise<void> {
    if (leaving) return;
    leaving = true;
    const response = await fetch(getRoute.current('ContestantAppIdentityProviderAuthorize'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intent: 'sign_in' })
    }).catch(() => undefined);
    const authorizeUrl = response?.ok
      ? await response
          .json()
          .then((body: { authorizeUrl?: unknown }) => body?.authorizeUrl)
          .catch(() => undefined)
      : undefined;
    if (typeof authorizeUrl === 'string' && authorizeUrl) {
      void leaveByFullLoad(authorizeUrl);
      return;
    }
    await goto(getRoute.current({ route: 'ContestantAppIdentityProviderError', error: OIDC_ERROR.registrationFailed }));
  }

  /**
   * End the loading form when the page is shown again from the browser's page cache, as Back from the provider can do.
   */
  function handlePageShow(event: PageTransitionEvent): void {
    if (event.persisted) leaving = false;
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

<svelte:window onpageshow={handlePageShow} />

<MainContent
  title={contestantAppName}
  data-testid="contestant-login"
  data-register-offered={String(registerOffered)}
  data-answers-locked={String(contestantCtx.answersLocked)}>
  {#snippet hero()}
    <PosterImage
      src={contestantCtx.appCustomization.current.contestantPoster?.url ?? '/images/hero-contestant.png'}
      srcDark={contestantCtx.appCustomization.current.contestantPoster?.urlDark}
      alt={contestantCtx.appCustomization.current.contestantPoster?.alt} />
  {/snippet}

  {#snippet heading()}
    <HeadingGroup>
      <h1 tabindex="-1" aria-describedby={notice ? noticeId : undefined}>{contestantAppName}</h1>
    </HeadingGroup>
  {/snippet}

  <LiveErrorMessage
    id={noticeId}
    class="my-md"
    message={notice?.message}
    data-testid="login-notice"
    data-reason={notice?.reason} />

  {#if contestantCtx.answersLocked}
    <p class="text-center" data-testid="login-answers-locked-info">
      {t('contestantApp.login.answersLockedInfo')}
    </p>
  {/if}

  {#snippet primaryActions()}
    <Button
      variant="main"
      href={signInRoute}
      text={t('contestantApp.login.signInWithEmail')}
      data-testid="login-sign-in-link" />
    {#if providerSignInOffered}
      <Button
        type="button"
        text={t('contestantApp.login.signInWithIdentityProvider')}
        disabled={!mounted}
        loading={leaving}
        onclick={handleProviderSignIn}
        data-testid="login-identity-provider-sign-in" />
    {/if}
    {#if registerOffered}
      <TextDivider text={t('common.or')} class="my-sm" />
      <Button
        variant="main"
        href={getRoute.current('ContestantAppRegister')}
        text={t('contestantApp.register.register')}
        data-testid="login-register-link" />
    {/if}
    <Button
      href={getRoute.current('ContestantAppHelp')}
      text={t('contestantApp.help.title')}
      data-testid="login-help-link" />
    {#if !contestantCtx.appSettings.projectClosed}
      <!-- The loads rerun on the way to the Voter App, so that the nominations the user-data load added are dropped -->
      <Button
        onclick={() => goto(getRoute.current('Home'), { refreshAll: true })}
        text={t('contestantApp.common.voterApp')}
        data-testid="login-voter-app-link" />
    {/if}
    {#if contestantCtx.appCustomization.current.partnerLogos?.length}
      <PartnerLogoStrip logos={contestantCtx.appCustomization.current.partnerLogos} class="mt-xl" />
    {/if}
    <Footer />
  {/snippet}
</MainContent>
