<!--@component

# Admin app login page

- The `/admin` routes redirect here if there is no auth token in the cookie, with no error to show. A possible error is defined by the `errorMessage` search param
- A refused sign-in shows one sentence chosen by the status of the refusal. The same sentence is shown from the `form` prop when the page is rendered after a post its script did not make, before any reason the page was opened for
- The message under the password field says why the visitor was sent here, for the reasons `#lib/admin/utils/loginError` knows: the user's data could not be read and no session was left, the user may not use the Admin App, a logout count ran out with no one to cancel it, or the user logged out in another tab or window. The reason is read from the page's load, which answers the automatic logout when the request hook has just ended the session at a count's end, else from `errorMessage`. Any other value shows nothing, and no text from the address bar is rendered. The message is the Admin App's status banner in alert mode, mounted before any message so the first one is announced; it can be dismissed like every other Admin error, and a new refusal shows it again, also with the same sentence
- The heading takes the focus the root layout moves after a navigation, and while a message is shown it names the message as its description, so a screen reader that lands on the heading is given the sentence with it
- Shows login form. Until both an address and a password are typed, the sign-in button is disabled but stays in the Tab order: the sentence above it says what is missing and is its description, and a press of it moves focus to the first empty field
- Under the form, "Forgot Password?" and "I have not set a password yet" each lead to the forgot-password page, carrying the typed address when there is one. A recovery mail asked for there is one whose link lands in the Admin App
- The form posts to the login route by its full path, so a sign-in reaches the route's action wherever the page stands, also at another route's address after Back
- The hero is the project's admin poster pair (the dark one by `prefers-color-scheme`) with its alt, or the default admin poster when the project has none; the top bar shows the project's logo
- Below the form, a support button opens the support form with the sign-in failure. On the central host the page has no project, so the form says it cannot file and offers only the email to the static `admin.email`
- Below the support button, the project's partner logos, as on the Voter App's front page, when it has any; on the central host there are none
- The link to the Voter App is shown only on a host that serves a project, so not on the central host, and only while the project is open
- A sign-in on a page with no project leaves by a full load, so the contexts of the page it leads to start with that project's locales
- Uses 'frontpage' layout

## Data

- `signedOutReason`: The reason the page's load answers, shown before the one `errorMessage` names.
- `form.status`: The status of a refused sign-in, which the action's failure repeats as its data.

## Params

- `redirectTo`: The path to redirect to after successful login
- `errorMessage`: The `LoginError` (`#lib/admin/utils/loginError.ts`) to show, if the user has been logged out without making the sign-out on this page

-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { getErrorTranslationKey } from '#lib/admin/utils/loginError.ts';
  import { AUTH_RATE_LIMIT_MINUTES } from '#lib/auth/index.ts';
  import { BOT_CHECK_FIELD, botCheckSlot, withBotCheckToken } from '#lib/botCheck/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeadingGroup } from '#lib/components/headingGroup/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { PosterImage } from '#lib/components/posterImage/index.ts';
  import { leaveByFullLoad } from '#lib/components/preventNavigation/navigationGuards.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { Footer } from '#lib/dynamic-components/footer/index.ts';
  import { PartnerLogoStrip } from '#lib/dynamic-components/partnerLogoStrip/index.ts';
  import { applyAction, enhance } from '$app/forms';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { LoginError } from '#lib/admin/utils/loginError.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // `getRoute` is a stable rune-native `{ readonly current }` handle from AdminContext (inherited from AppContext); read `.current` directly.
  // `appSettings` is a reactive accessor — read via `ctx.appSettings`, never destructure (the alias below tracks it).
  const ctx = getAdminContext();
  const { getRoute, t } = ctx;
  const appSettings = $derived(ctx.appSettings);
  const { pageStyles } = getLayoutContext();

  ////////////////////////////////////////////////////////////////////
  // Handle form and error messages
  ////////////////////////////////////////////////////////////////////

  const redirectTo = page.url.searchParams.get('redirectTo');

  /** The id of the message, which the heading names as its description while it is shown. */
  const messageId = $props.id();

  /**
   * The sentence for a refused sign-in.
   * @param refusal - The status of the refusal.
   */
  function failureSentence(refusal: number): string {
    if (refusal === 400) return t('error.wrongEmailOrPassword');
    if (refusal === 403) return t('error.403');
    if (refusal === 422) return t('common.botCheck.failed');
    if (refusal === 429) return t('common.account.tooManyAttempts', { minutes: AUTH_RATE_LIMIT_MINUTES });
    return t('error.general');
  }

  /** The message key of why the page was opened, the load's reason before the address bar's, read once: later messages come from the form's handler. */
  // svelte-warning: accepted — the load's reason and the address bar are read once at init; later messages come from the form's handler.
  // svelte-ignore state_referenced_locally
  const reasonKey =
    getErrorTranslationKey(data.signedOutReason ?? null) ??
    getErrorTranslationKey(page.url.searchParams.get('errorMessage') as LoginError | null);

  /** The message the page opens with, read once: the refusal of the post the page was rendered from, else why the page was opened. */
  // svelte-warning: accepted — the opening message is read once at init; later messages come from the form's handler.
  // svelte-ignore state_referenced_locally
  const initialMessage = form?.status ? failureSentence(form.status) : reasonKey ? t(reasonKey) : undefined;

  let email = $state('');
  let errorMessage = $state<string | undefined>(initialMessage);
  let password = $state('');
  let status = $state<ActionStatus>(initialMessage ? 'error' : 'idle');
  /** Counts the refusals, so a dismissed message shows again on the next one even with the same sentence. */
  let refusals = $state(0);

  let canSubmit = $derived(!!(status !== 'loading' && email && password));
  /** Whether an address or a password is still to be typed, which the sentence above the sign-in button says. */
  const credentialsMissing = $derived(!email || !password);
  const SUBMIT_REASON_ID = 'admin-login-submit-reason';

  /**
   * Move focus to the first field still empty.
   */
  function focusEmptyField(): void {
    document.getElementById(email ? 'password' : 'email')?.focus();
  }

  /** The forgot-password page, with the typed address when there is one. */
  const forgotPasswordHref = $derived.by(() => {
    const address = email.trim();
    return getRoute.current(address ? { route: 'AdminAppForgotPassword', email: address } : 'AdminAppForgotPassword');
  });

  /**
   * The email kind of `Input` takes an entry in when it is committed, so every keystroke is written here: it is what enables the sign-in while the address is typed.
   */
  function handleEmailInput({ currentTarget }: { currentTarget: EventTarget & HTMLElement }): void {
    if (currentTarget instanceof HTMLInputElement) email = currentTarget.value;
  }

  ///////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

<MainContent title={t('adminApp.login.title')}>
  {#snippet hero()}
    <PosterImage
      src={ctx.appCustomization.current.adminPoster?.url ?? '/images/hero-admin.png'}
      srcDark={ctx.appCustomization.current.adminPoster?.urlDark}
      alt={ctx.appCustomization.current.adminPoster?.alt} />
  {/snippet}

  {#snippet heading()}
    <HeadingGroup>
      <h1 class="text-primary" tabindex="-1" aria-describedby={status === 'error' ? messageId : undefined}>
        {t('adminApp.login.appTitle')}
      </h1>
      <h2 class="text-base-content">{t('adminApp.login.appSubtitle')}</h2>
    </HeadingGroup>
  {/snippet}

  <p class="mt-md">{t('adminApp.login.instructions')}</p>

  <form
    class="flex w-full flex-col flex-nowrap items-center"
    method="POST"
    action={getRoute.current('AdminAppLogin')}
    use:enhance={({ formData }) => {
      status = 'loading';
      async function handleResult({
        update,
        result
      }: Parameters<Exclude<Awaited<ReturnType<SubmitFunction>>, void>>[0]): Promise<void> {
        if (result.type === 'failure') {
          await update();
          status = 'error';
          errorMessage = failureSentence(result.status);
          refusals += 1;
          return;
        }
        // The i18n context takes the offered locales once, when the document starts, and those of a page with no project are the whole pool.
        if (result.type === 'redirect' && page.data.projectId === null) {
          await leaveByFullLoad(result.location);
          return;
        }
        // One navigation, so a sign-in writes one history entry.
        await applyAction(result);
        status = 'success';
      }
      return withBotCheckToken(
        () => t('common.botCheck.label'),
        (token) => {
          if (token) formData.set(BOT_CHECK_FIELD, token);
          return handleResult;
        }
      );
    }}>
    <div class="flex w-full flex-col items-center">
      <input hidden name="redirectTo" value={redirectTo} />
      <div class="mb-md w-full max-w-md">
        <Input
          bind:value={email}
          type="email"
          validate={false}
          id="email"
          label={t('common.email')}
          hideLabel
          name="email"
          autocomplete="email"
          inputmode="email"
          autocapitalize="none"
          spellcheck="false"
          aria-required="true"
          onShadedBg
          oninput={handleEmailInput} />
      </div>
      <div class="mb-md w-full max-w-md">
        <Input
          bind:value={password}
          type="password"
          id="password"
          label={t('common.password')}
          hideLabel
          name="password"
          autocomplete="current-password"
          aria-required="true"
          data-testid="password-field"
          onShadedBg />
      </div>
      <StatusBanner
        mode="alert"
        tone="error"
        {messageId}
        message={status === 'error' ? (errorMessage ?? '') : ''}
        dismissKey={refusals}
        class="mb-md w-full max-w-md"
        data-testid="admin-login-notice" />
      {#if credentialsMissing}
        <p id={SUBMIT_REASON_ID} class="mb-md text-center" data-testid={SUBMIT_REASON_ID}>
          {t('adminApp.login.fillInFirst')}
        </p>
      {/if}
      <div class="w-full" {@attach botCheckSlot}></div>
      <Button
        type="submit"
        disabled={!canSubmit}
        disabledReasonId={credentialsMissing ? SUBMIT_REASON_ID : undefined}
        onDisabledPress={focusEmptyField}
        loading={status === 'loading'}
        text={t('common.login')}
        variant="main" />
      <div class="mt-md flex flex-col items-center">
        <Button
          href={forgotPasswordHref}
          text={t('common.account.forgotPassword')}
          data-testid="admin-login-forgot-password" />
        <Button
          href={forgotPasswordHref}
          text={t('common.account.noPasswordYet')}
          data-testid="admin-login-no-password-yet" />
      </div>
    </div>

    <div class="mt-lg">
      {#if data.projectId !== null && !appSettings.projectClosed}
        <Button
          onclick={() => goto(getRoute.current('Home'), { refreshAll: true })}
          text={t('contestantApp.common.voterApp')}
          class="mx-auto" />
      {/if}
    </div>
  </form>

  <ContactSupport failure="sign-in" variant="normal" icon={null} class="mt-lg" />

  <PartnerLogoStrip logos={ctx.appCustomization.current.partnerLogos} class="mt-xl" />

  <Footer />
</MainContent>
