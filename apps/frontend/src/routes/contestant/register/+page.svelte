<!--@component

# Contestant app registration page

Lists the ways the project lets a visitor register, and leads each where it must. A decorative hero emoji stands above the heading.

- The modes listed are the ones the application settings offer, in a fixed order: the identity provider, the email address and the registration code. With several, each is a radio whose panel opens when it is chosen, and nothing is chosen on arrival. With exactly one, its panel is shown directly. The page is never rendered with none: its server load leads to the login page then.
- An address whose `mode` parameter names a listed mode, as the identity provider's error screen's Try again does, opens that mode's panel when the page mounts. The parameter is read in the page, never in a load; a mode that is not listed chooses nothing.
- The identity provider's panel is a form whose one fact is the entity type registered, among the types the provider's mode is allowed for. With one type, a sentence names it and nothing is asked. With two, a sentence says both can be registered and a group of bordered radios asks which, with nothing chosen on arrival: Continue with none chosen sends nothing, says to choose one and moves focus to the first type. The type chosen is kept while the page is shown, when another mode is chosen and the provider's is chosen back. A line says where Continue leads. Continue posts the type to the authorize endpoint, under the page's locale, which the provider is asked to show its screens in, and, on its answer, the browser leaves for the provider; the type travels in the request's body and in an httpOnly cookie the endpoint sets, never in an address. Continue stays in its loading form until the page is left. A refusal of the type leads to the identity provider's error screen with `mode_not_allowed`, and any other failure with `registration_failed`; the page shows no provider error of its own. A page restored from the browser's page cache, by Back from the provider, ends the loading form.
- The email panel takes an address. Continue asks for a sign-in link to it and opens the "email sent" screen when the request has settled, whatever it settled as. Nothing of the request's answer is read, but for a request the function refused because the caller has made more requests than its limit admits: the page then stays, and the field shows the sentence the code panel shows for that refusal and takes focus. The code check and the link request share that limit.
- The code panel takes a registration code. Continue checks it: a code nobody has claimed leads to the screen that asks for an address, and a claimed code to the screen that signs its holder in. The code is held in the entry flow for that screen, and is in no address. A check the function refused because the caller has made more attempts than its limit admits is shown at the field as a sentence naming the wait, in whole minutes rounded up; the refusal comes before the code is looked at, so it says nothing about the code. Every other answer of the check, and every other failed check, is shown as one sentence at the field, with the code left as it was typed, so that the page says nothing of why a code was not confirmed.
- Continue is always available. A press with no mode chosen sends nothing, says to choose one and moves focus to the first radio. A press with the open panel's field empty or unusable sends nothing, says what to enter at the field and moves focus there.
- Each panel is a form of its own, and the radios are in no form, so the open form holds at most one field. Each form is declared as a post although no server action answers it, so that a submit the page's script did not catch could not write an address or a code into the address bar. Continue needs the page's script, so it is natively disabled until the page has mounted.
- What was typed in a panel is kept while the page is shown, when another mode is chosen and the first is chosen back.
- A browser that has once confirmed an address for this application, as its server load answers, is shown a notice above the modes: it looks as if the user is already registered, with links to the login screen and to the forgot-password screen. Its Dismiss posts to the page's `dismissRegistered` action, which removes the cookie that brings the notice; once the action has succeeded the notice is gone without a reload, and focus moves to the page's heading.

## Settings

- `contestantApp.servedEntityTypes` and `access.contestantEditing`: Together they decide which modes are listed, and which entity types the identity provider's panel registers.
- `contestantApp.servedEntityTypes`: The entity types the project serves also decide the app's name above the heading.

-->

<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { RegistrationCodeField } from '#contestant/components/registrationCodeField/index.ts';
  import { RegistrationModeSelector } from '#contestant/components/registrationModeSelector/index.ts';
  import { getContestantAppName } from '#contestant/utils/contestantAppName.ts';
  import { OIDC_ERROR } from '#contestant/utils/oidcError.ts';
  import { identityProviderEntityTypes, listedRegistrationModes } from '#contestant/utils/registrationOffer.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { TooManyRequestsError } from '#lib/api/base/tooManyRequestsError.ts';
  import { entryRefusalText } from '#lib/auth/entryFlow/index.ts';
  import { botCheckSlot } from '#lib/botCheck/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { EmailField } from '#lib/components/emailField/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { leaveByFullLoad } from '#lib/components/preventNavigation/navigationGuards.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { applyAction, enhance } from '$app/forms';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { ContestantAppNameKey, RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Stable references are destructured. `appSettings` is a reactive accessor, read as `contestantCtx.appSettings` inside each tracking scope: see CLAUDE.md "Context Destructuring Rule".
  const contestantCtx = getContestantContext();
  const { checkInvitationCode, getRoute, holdEntryCode, sendEntryLink, t } = contestantCtx;
  const contestantAppName = $derived(getContestantAppName({ appSettings: contestantCtx.appSettings, t }));
  const { pageStyles } = getLayoutContext();

  ////////////////////////////////////////////////////////////////////
  // The notice for a browser that has confirmed an address
  ////////////////////////////////////////////////////////////////////

  const uid = $props.id();
  const registeredNoticeTitleId = `${uid}-registered-notice-title`;
  let titleHeading: HTMLHeadingElement | undefined = $state();
  /** Whether the notice was dismissed while the page is shown. */
  let registeredDismissed = $state(false);
  const showsRegisteredNotice = $derived(data.registered && !registeredDismissed);

  /**
   * The Dismiss of the notice: once the action has succeeded the notice is gone and focus is on the page's heading, as the notice took the focused control with it. Any other result is handed to the page.
   */
  function handleDismissRegistered(): ReturnType<SubmitFunction> {
    return async ({ result }) => {
      if (result.type !== 'success') {
        await applyAction(result);
        return;
      }
      registeredDismissed = true;
      await tick();
      titleHeading?.focus();
    };
  }

  ////////////////////////////////////////////////////////////////////
  // The modes
  ////////////////////////////////////////////////////////////////////

  /** The modes the project offers, in the order they are shown. */
  const listed = $derived(listedRegistrationModes(contestantCtx.appSettings));

  let selector: RegistrationModeSelector | undefined = $state();
  /** The mode chosen among several. The selector never writes it for a single mode. */
  let selected = $state<RegistrationMode>();
  let modesError = $state<string>();

  /** The mode whose panel is shown: the one listed mode, else the chosen one while it is listed. */
  const mode = $derived.by(() => {
    if (listed.length === 1) return listed[0];
    return selected && listed.includes(selected) ? selected : undefined;
  });

  ////////////////////////////////////////////////////////////////////
  // The panels' forms
  ////////////////////////////////////////////////////////////////////

  const emailFormId = `${uid}-email-form`;
  const codeFormId = `${uid}-code-form`;
  const providerFormId = `${uid}-provider-form`;

  /** The entity types the provider's panel registers, in the order they are offered. Not empty while the provider's mode is listed. */
  const providerEntityTypes = $derived(identityProviderEntityTypes(contestantCtx.appSettings));

  /** The panel's sentence for each set of types it can register. */
  const PROVIDER_INTRO: Record<ContestantAppNameKey, TranslationKey> = {
    candidate: 'contestantApp.register.identityProvider.intro.candidate',
    organization: 'contestantApp.register.identityProvider.intro.organization',
    candidateAndOrganization: 'contestantApp.register.identityProvider.intro.candidateAndOrganization'
  };

  /** The text of each type's option. */
  const TYPE_OPTION: Record<ServedEntityType, TranslationKey> = {
    candidate: 'contestantApp.register.identityProvider.types.candidate',
    organization: 'contestantApp.register.identityProvider.types.organization'
  };

  const providerIntro = $derived(
    t(PROVIDER_INTRO[providerEntityTypes.length === 1 ? providerEntityTypes[0] : 'candidateAndOrganization'])
  );

  /** Whether the panel asks which type: only when it registers more than one. */
  const asksType = $derived(providerEntityTypes.length > 1);

  /** The options of the type group, in the order the types are offered. */
  const typeOptions = $derived(
    providerEntityTypes.map((entityType) => ({ value: entityType, label: t(TYPE_OPTION[entityType]) }))
  );

  let typeGroup: RadioGroup<ServedEntityType> | undefined = $state();
  /** The type chosen among several. Held here and not in the radios, which are removed with their panel. */
  let selectedType = $state<ServedEntityType>();
  let typeError = $state<string>();

  /** The type Continue sends: the one registered, else the chosen one while it is offered. */
  const providerEntityType = $derived.by(() => {
    if (!asksType) return providerEntityTypes[0];
    return selectedType && providerEntityTypes.includes(selectedType) ? selectedType : undefined;
  });

  let emailField: EmailField | undefined = $state();
  let codeField: RegistrationCodeField | undefined = $state();
  // What was typed is held here and not in the fields, which are removed with their panel.
  let email = $state('');
  let code = $state('');
  let emailError = $state<string>();
  let codeError = $state<string>();
  /** Why the code field is in error: nothing was typed, the code typed was not confirmed, or the caller has made more attempts than the limit admits. */
  let codeErrorReason = $state<'required' | 'unconfirmed' | 'tooManyAttempts'>();

  let mounted = $state(false);
  /** Whether a link request is in flight. */
  let requesting = $state(false);
  /** Whether a code is being checked. */
  let checking = $state(false);
  /** Whether the identity provider's flow has been started and the page is being left. */
  let leaving = $state(false);

  /** How a panel's text is aligned: centred where the one panel stands alone on the page, and starting where the option's text starts inside an option's block. */
  const alignClass = $derived(listed.length === 1 ? 'text-center' : 'text-start');

  /** The id of the open panel's form, which Continue submits. */
  const openFormId = $derived(
    mode === 'identity_provider'
      ? providerFormId
      : mode === 'email'
        ? emailFormId
        : mode === 'code'
          ? codeFormId
          : undefined
  );

  onMount(() => {
    mounted = true;
    const asked = page.url.searchParams.get('mode');
    const named = listed.find((listedMode) => listedMode === asked);
    if (listed.length > 1 && named) selected = named;
  });

  /**
   * Continue while no form is open, which is while no mode is chosen: it says to choose one.
   */
  function handleContinue(): void {
    if (requesting || checking || leaving) return;
    modesError = t('contestantApp.register.modes.required');
    selector?.focusFirst();
  }

  /**
   * Start the identity provider's flow for the panel's type. With several types and none chosen it sends nothing, says to choose one and moves focus to the first type. On the endpoint's answer the browser leaves for the provider, and the loading form is kept until it has. A refusal of the type and every other failure lead to the identity provider's error screen.
   */
  async function handleProviderSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (requesting || checking || leaving) return;
    const entityType = providerEntityType;
    if (asksType && !entityType) {
      typeError = t('contestantApp.register.identityProvider.types.required');
      typeGroup?.focusFirst();
      return;
    }
    leaving = true;
    const response = await fetch(getRoute.current('ContestantAppIdentityProviderAuthorize'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entityType ? { entityType } : {})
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
    const error = response?.status === 403 ? OIDC_ERROR.modeNotAllowed : OIDC_ERROR.registrationFailed;
    await goto(getRoute.current({ route: 'ContestantAppIdentityProviderError', error }));
  }

  /**
   * End the loading form when the page is shown again from the browser's page cache, as Back from the provider can do.
   */
  function handlePageShow(event: PageTransitionEvent): void {
    if (event.persisted) leaving = false;
  }

  /**
   * Submit the open panel's form on Enter in its field, as Enter in a field inside that form would.
   * @param event - A keydown bubbled from the field.
   */
  function submitOnEnter(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement)) return;
    const form = openFormId ? document.getElementById(openFormId) : null;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();
    form.requestSubmit();
  }

  async function handleEmailSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (requesting || checking) return;
    const address = email.trim();
    // Emptiness is asked first: the control reports an empty field as invalid too, and the two have different messages.
    if (!address || !emailField?.checkValidity()) {
      emailError = address ? t('components.input.error.invalidEmail') : t('common.account.emailRequired');
      emailField?.focus();
      return;
    }
    requesting = true;
    const refusal = await sendEntryLink({ origin: 'register', email: address });
    if (refusal) {
      requesting = false;
      emailError = entryRefusalText(refusal, t);
      // The main button was natively disabled during the request, so focus is placed once the field is editable again.
      await tick();
      emailField?.focus();
      return;
    }
    await goto(getRoute.current('ContestantAppEmailSent'));
    requesting = false;
  }

  async function handleCodeSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (requesting || checking) return;
    const typed = code.trim();
    if (!typed) {
      codeErrorReason = 'required';
      codeError = t('contestantApp.register.codeRequired');
      codeField?.focus();
      return;
    }
    checking = true;
    // A refusal over the attempt limit says nothing about the code, so it is named with the wait; every other failed check is read as a code that was not confirmed.
    let retryAfterSeconds: number | undefined;
    const status = await checkInvitationCode({ code: typed }).catch((error: unknown) => {
      if (error instanceof TooManyRequestsError) retryAfterSeconds = error.retryAfterSeconds;
      return undefined;
    });
    if (status === 'valid' || status === 'used') {
      // The code is held before the navigation: the screen it leads to renders only over a held code.
      holdEntryCode({ code: typed, status });
      await goto(
        getRoute.current(status === 'valid' ? 'ContestantAppRegisterCodeEmail' : 'ContestantAppRegisterCodeSignIn')
      );
      checking = false;
      return;
    }
    checking = false;
    if (retryAfterSeconds === undefined) {
      codeErrorReason = 'unconfirmed';
      codeError = t('contestantApp.register.codeUnconfirmed');
    } else {
      codeErrorReason = 'tooManyAttempts';
      codeError = t('common.account.tooManyAttempts', { minutes: Math.ceil(retryAfterSeconds / 60) });
    }
    // The main button was natively disabled during the check, so focus is placed once the field is editable again.
    await tick();
    codeField?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

<svelte:window onpageshow={handlePageShow} />

<MainContent
  title={t('contestantApp.register.title')}
  data-testid="contestant-register"
  data-modes={listed.join(' ')}
  data-mode-selected={mode ?? ''}
  data-register-state={checking ? 'checking' : 'idle'}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('contestantApp.register.heroEmoji')} />
    </figure>
  {/snippet}

  {#snippet heading()}
    <HeadingGroup>
      <PreHeading>{contestantAppName}</PreHeading>
      <h1 tabindex="-1" bind:this={titleHeading}>{t('contestantApp.register.title')}</h1>
    </HeadingGroup>
  {/snippet}

  {#if showsRegisteredNotice}
    <section
      aria-labelledby={registeredNoticeTitleId}
      class="bg-base-100 gap-md p-lg mb-md flex w-full flex-col rounded-lg"
      data-testid="contestant-register-registered-notice">
      <h2 id={registeredNoticeTitleId}>{t('contestantApp.register.registeredNotice.title')}</h2>
      <p>{t('contestantApp.register.registeredNotice.content')}</p>
      <div class="gap-sm flex flex-col items-center">
        <Button
          href={getRoute.current('ContestantAppLogin')}
          variant="main"
          text={t('common.login')}
          data-testid="contestant-register-registered-notice-login" />
        <Button
          href={getRoute.current('ContestantAppForgotPassword')}
          text={t('common.account.forgotPassword')}
          data-testid="contestant-register-registered-notice-forgot-password" />
        <form method="POST" action="?/dismissRegistered" use:enhance={handleDismissRegistered}>
          <Button type="submit" text={t('common.close')} data-testid="contestant-register-registered-notice-dismiss" />
        </form>
      </div>
    </section>
  {/if}

  <RegistrationModeSelector modes={listed} bind:selected bind:error={modesError} bind:this={selector}>
    {#snippet panel(panelMode)}
      {#if panelMode === 'identity_provider'}
        <div
          class="gap-md flex w-full flex-col"
          data-testid="register-identity-provider-form"
          data-entity-types={providerEntityTypes.join(' ')}>
          <p class={alignClass}>{providerIntro}</p>
          {#if asksType}
            <RadioGroup
              bind:this={typeGroup}
              bind:selected={selectedType}
              bind:error={typeError}
              legend={t('contestantApp.register.identityProvider.types.legend')}
              name="entityType"
              options={typeOptions}
              legendProps={{ class: `mb-sm ${alignClass}` }}
              radioProps={(entityType) => ({
                'data-testid': 'register-entity-type-input',
                'data-entity-type': entityType
              })}
              errorTestId="register-entity-types-error"
              data-testid="register-entity-types" />
          {/if}
          <p class="small-info {alignClass}">{t('contestantApp.register.identityProvider.redirectInfo')}</p>
        </div>
      {:else if panelMode === 'email'}
        <div class="gap-md flex w-full flex-col">
          <p class={alignClass}>{t('contestantApp.register.emailInfo')}</p>
          <EmailField
            bind:this={emailField}
            bind:value={email}
            bind:error={emailError}
            onkeydown={submitOnEnter}
            autocomplete="email"
            data-testid="register-email"
            errorTestId="register-email-error" />
        </div>
      {:else}
        <div class="gap-md flex w-full flex-col">
          <p class={alignClass}>{t('contestantApp.register.enterCode')}</p>
          <RegistrationCodeField
            bind:this={codeField}
            bind:value={code}
            bind:error={codeError}
            errorReason={codeErrorReason}
            onkeydown={submitOnEnter}
            data-testid="register-code"
            errorTestId="register-code-error" />
        </div>
      {/if}
    {/snippet}
  </RegistrationModeSelector>

  <!-- The open panel's form stands after the modes and holds nothing: Continue names it, and Enter in the panel's field submits it. Safari's own arrow-key movement among the radios, the one VoiceOver uses, ends at a form element or at a control of another form than the radios', so the radios and the fields belong to none. -->
  {#if openFormId}
    <form
      id={openFormId}
      method="POST"
      novalidate
      onsubmit={mode === 'identity_provider'
        ? handleProviderSubmit
        : mode === 'email'
          ? handleEmailSubmit
          : handleCodeSubmit}>
    </form>
  {/if}

  {#snippet primaryActions()}
    <div class="w-full" {@attach botCheckSlot}></div>
    {#if openFormId}
      <Button
        type="submit"
        form={openFormId}
        variant="main"
        text={t('common.continue')}
        disabled={!mounted}
        loading={requesting || checking || leaving}
        data-testid="register-submit" />
    {:else}
      <Button
        type="button"
        variant="main"
        text={t('common.continue')}
        disabled={!mounted}
        onclick={handleContinue}
        data-testid="register-submit" />
    {/if}
    <Button
      href={getRoute.current('ContestantAppLoginEmail')}
      text={t('contestantApp.register.didYouAlreadyRegister')}
      data-testid="register-login-link" />
    <Button href={getRoute.current('ContestantAppLogin')} text={t('common.return')} data-testid="register-return" />
  {/snippet}
</MainContent>
