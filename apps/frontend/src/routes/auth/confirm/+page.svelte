<!--@component

# The confirm page between a mailed link and its verification

A mailed link opens this page, which verifies nothing. Its form holds the link's token, type and next path in hidden fields, the token copied from the link's fragment by the script in the head when the form is submitted, and Continue posts it to this route's action, which verifies the link and lands the user. So a mail scanner or a prefetcher that only fetches the link spends nothing.

- The page belongs to neither app and renders under the root layout alone, as the error page does.
- The sentence under the title says what Continue does for the link's type.
- In a browser that is signed in, a notice says so and that continuing signs that account out, and Cancel, a link beside Continue, leads back to that account's app. The notice names no account: the page cannot know whose the link is until it is verified.
- A second press while a post runs sends nothing.
- On a page with no project a verified link leaves by a full load, so the contexts of the page it leads to start with that project's locales.
- Continue is never disabled. Until the page has hydrated, a script in the head (`earlySubmitGuard.ts`) cancels the post the browser would make itself, so an early press spends nothing; when the page's scripts fail to load or to start, the browser's own post goes through. With JavaScript off the token stays in the fragment, and the post ends on the login page with the auth error.

-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { leaveByFullLoad } from '#lib/components/preventNavigation/navigationGuards.ts';
  import { t } from '#lib/i18n/index.ts';
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import {
    EARLY_SUBMIT_GUARD_SCRIPT,
    FRAGMENT_FIELD_ATTRIBUTE,
    GUARDED_FORM_ATTRIBUTE,
    HYDRATED_FORM_ATTRIBUTE
  } from './earlySubmitGuard';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  /** The sentence under the title, for each type of link the page is opened for. */
  const INTRO: Record<PageData['type'], TranslationKey> = {
    magiclink: 'authConfirm.intro.magiclink',
    recovery: 'authConfirm.intro.recovery',
    email_change: 'authConfirm.intro.email_change'
  };

  const formId = $props.id();

  let submitting = $state(false);

  /** Whether the page has hydrated, so that a submit goes through `enhance` and the head's guard lets it through. */
  let hydrated = $state(false);
  onMount(() => {
    hydrated = true;
  });

  /**
   * Called with a submit of the form before it is posted. Cancels a post made while another runs, and otherwise lets the action's redirect be followed, by a full load on a page with no project.
   */
  function handleSubmit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    if (submitting) {
      cancel();
      return;
    }
    submitting = true;
    return async ({ update, result }) => {
      // The i18n context takes the offered locales once, when the document starts, and those of a page with no project are the whole pool.
      if (result.type === 'redirect' && page.data.projectId === null) {
        await leaveByFullLoad(result.location);
        return;
      }
      await update();
      submitting = false;
    };
  }
</script>

<svelte:head>
  {@html EARLY_SUBMIT_GUARD_SCRIPT}
</svelte:head>

<main class="bg-base-300 flex min-h-dvh w-full flex-col">
  <MainContent title={t('authConfirm.title')} data-testid="auth-confirm-page" data-type={data.type}>
    <p class="text-center">{t(INTRO[data.type])}</p>

    {#if data.signedIn}
      <p class="mt-md text-center font-bold" data-testid="auth-confirm-signed-in">{t('authConfirm.signedIn')}</p>
    {/if}

    <form
      id={formId}
      method="POST"
      use:enhance={handleSubmit}
      {...{ [GUARDED_FORM_ATTRIBUTE]: '', [HYDRATED_FORM_ATTRIBUTE]: hydrated ? '' : undefined }}>
      <input type="hidden" name="token_hash" value={data.tokenHash ?? ''} {...{ [FRAGMENT_FIELD_ATTRIBUTE]: '' }} />
      <input type="hidden" name="type" value={data.type} />
      {#if data.next}
        <input type="hidden" name="next" value={data.next} />
      {/if}
    </form>

    {#snippet primaryActions()}
      <Button
        type="submit"
        form={formId}
        variant="main"
        text={t('authConfirm.continue')}
        loading={submitting}
        data-testid="auth-confirm-continue" />
      {#if data.signedIn}
        <Button href={data.cancelRoute} text={t('authConfirm.cancel')} data-testid="auth-confirm-cancel" />
      {/if}
    {/snippet}
  </MainContent>
</main>
