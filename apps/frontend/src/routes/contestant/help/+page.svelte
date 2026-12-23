<!--@component

# Contestant app help page

Shows a FAQ and the support section, which holds the support form inline and carries the anchor the support links of other pages lead to. The form files with the entity the page's query names as `?entityType=&entityId=` (a served entity type and a canonical uuid, else none; the server keeps it only for an editor of that entity), and prefills the reply field with the signed-in user's address.

### Settings

- `admin.email`: The address the support form's fallback email writes to.
- `contestantApp.servedEntityTypes`: The entity types the project serves, which decide the app's name in the ingress.
-->

<script lang="ts">
  import { getContestantAppName } from '#contestant/utils/contestantAppName.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Expander } from '#lib/components/expander/index.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { SUPPORT_ANCHOR } from '#lib/dynamic-components/contactSupport/index.ts';
  import { SupportForm } from '#lib/dynamic-components/support/index.ts';
  import { supportEntityOf } from '#lib/support/supportOpenInput.ts';
  import { page } from '$app/state';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getContestantContext();
  const { appCustomization, getRoute, t } = ctx;
  // appSettings is a reactive accessor — read via ctx.appSettings inside $derived, never destructure.
  const contestantAppName = $derived(getContestantAppName({ appSettings: ctx.appSettings, t }));

  const entity = $derived(
    supportEntityOf(page.url.searchParams.get('entityType'), page.url.searchParams.get('entityId'))
  );
  // user is a reactive accessor: read via ctx.user inside $derived, never destructure. Outside the protected tree it is unset, so the page's own load supplies the signed-in user's address.
  const replyEmail = $derived(ctx.user?.email || page.data.replyEmail || undefined);
</script>

<MainContent title={t('contestantApp.help.title')}>
  <div class="mb-lg text-center">
    {t('contestantApp.help.ingress', { contestantAppName })}
  </div>

  {#each appCustomization.current.contestantAppFAQ ?? [] as faq}
    <Expander title={faq.question} variant="question-help">
      {faq.answer}
    </Expander>
  {:else}
    <p class="mt-lg text-secondary text-center">
      {t('contestantApp.help.noFAQ')}
    </p>
  {/each}

  <section id={SUPPORT_ANCHOR} aria-labelledby="{SUPPORT_ANCHOR}-heading" class="mt-lg w-full">
    <h2 id="{SUPPORT_ANCHOR}-heading" class="mb-md text-center">{t('support.title')}</h2>
    <SupportForm variant="inline" {entity} {replyEmail} />
  </section>

  {#snippet primaryActions()}
    <Button
      icon="next"
      variant="main"
      text={t('common.home')}
      href={getRoute.current(ctx.isAuthenticated ? 'ContestantAppHome' : 'ContestantAppLogin')}
      data-testid="contestant-help-home" />
  {/snippet}
</MainContent>
