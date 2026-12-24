<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { SupportForm } from '#lib/dynamic-components/support/index.ts';
  import { t } from '#lib/i18n/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/assertTranslationKey.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { page } from '$app/state';

  const description = $derived(page.error?.description || t('error.content'));
  const emoji = $derived(page.error?.emoji || t('dynamic.error.heroEmoji'));

  // The form is mounted when the disclosure opens, so its fill time and its context start then.
  let supportOpen = $state(false);

  // A load's own `error(status, message)` copy is shown as it is; the bare status string `handleError` returns is replaced by the status's translated message.
  const title = $derived.by(() => {
    const message = page.error?.message;
    if (message && message !== String(page.status)) return message;
    const key = assertTranslationKey(`error.${page.status}`);
    const translated = t(key);
    // A status with no message of its own in the catalogue.
    return translated === key ? t('error.default') : translated;
  });
</script>

<main class="gap-y-lg pb-safelgb pl-safelgl pr-safelgr pt-lg flex flex-grow flex-col items-center">
  <MainContent {title}>
    {#snippet hero()}
      <figure role="presentation">
        <HeroEmoji {emoji} />
      </figure>
    {/snippet}

    <div class="text-center [&_a]:underline">{@html sanitizeHtml(description)}</div>

    <details bind:open={supportOpen} class="mt-lg w-full" data-testid="error-support">
      <summary class="cursor-pointer text-center font-bold">{t('support.contactSupport')}</summary>
      {#if supportOpen}
        <p class="mt-md text-center">{t('support.errorPageLead')}</p>
        <SupportForm variant="inline" errorStatus={page.status} class="mt-md" />
      {/if}
    </details>
  </MainContent>
</main>
