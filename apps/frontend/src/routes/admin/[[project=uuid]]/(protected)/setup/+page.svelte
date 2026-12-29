<!--@component

# Admin project setup

The wizard that sets an empty project up. Once it has, the page is loaded anew, because its address and the app's own language list may have changed; it then says so and lists what to do next, and the answers can still be changed. A project with content of its own has no wizard. Each setup that lands sends `adminProject_setUp` with the number of `elections` and the `arrangement`.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { SetupWizard } from '#lib/admin/setup/components/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { servedHref } from '#lib/i18n/routing.ts';
  import { page } from '$app/state';
  import type { SetupAnswers } from '#lib/admin/setup/projectSetup.ts';
  import type { SetupReply } from '#lib/admin/setup/setupReply.type.ts';
  import type { LocaleRouting } from '#lib/i18n/routing.ts';
  import type { Route } from '#lib/routes/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: SetupReply | null } = $props();

  // `t`, `getRoute` and `track` are stable references.
  const { t, getRoute, track } = getAdminContext();

  /** Whether the page was loaded anew after a setup, and shows what to do next in place of the wizard. Read from the address at once, so that the wizard is not shown first. */
  let done = $state(page.url.searchParams.has('created'));
  /** Whether the setup is told in the status line, which has to be on the page, empty, before its message. */
  let announced = $state(false);
  /** Whether the wizard was opened from the list of what to do next, and takes the focus of the button that did it. */
  let reopened = $state(false);
  onMount(() => {
    announced = takeOutcome() === 'created';
  });

  const setup = $derived(data.setup);
  const arrangement = $derived(setup && setup.state !== 'closed' ? setup.answers.arrangement : null);

  function handleCreated({ elections, arrangement }: SetupAnswers, routing: LocaleRouting): void {
    track('adminProject_setUp', { elections: elections.length, arrangement: arrangement! });
    window.location.assign(withOutcome(servedHref(page.url.pathname, routing), 'created'));
  }

  function reopen(): void {
    done = false;
    reopened = true;
  }
</script>

{#snippet link(route: Route, title: TranslationKey)}
  <Button href={getRoute.current(route)} class="w-auto" text={t(title)} icon="next" iconPos="right" />
{/snippet}

<AdminPage title={t('adminApp.setup.title')}>
  {#snippet ingress()}
    {#if setup && setup.state !== 'closed' && !done}
      <p>{t('adminApp.setup.intro')}</p>
    {/if}
  {/snippet}

  <div class="gap-lg mx-auto flex w-full max-w-xl flex-col">
    <StatusBanner
      tone="success"
      dismissible={false}
      message={done && announced ? t('adminApp.setup.done.message') : ''}
      data-testid="admin-setup-done" />
    {#if setup?.state === 'closed'}
      <p data-testid="admin-setup-closed">{t('adminApp.setup.closed')}</p>
      <Button href={getRoute.current('AdminAppHome')} text={t('adminApp.common.home')} icon="previous" iconPos="left" />
    {:else if setup && done}
      <section class="gap-md flex flex-col">
        <h2 class="text-lg font-bold">{t('adminApp.setup.done.next')}</h2>
        <ol class="gap-lg ps-lg flex list-decimal flex-col">
          {#if arrangement !== 'single'}
            <li>
              <div class="flex flex-col items-start">
                <p>{t('adminApp.setup.done.constituencies')}</p>
                {#if arrangement === 'nested'}
                  <p>{t('adminApp.setup.done.nested')}</p>
                {/if}
                {@render link('AdminAppConstituencies', 'adminApp.structure.constituencies.title')}
                {@render link('AdminAppConstituencyGroups', 'adminApp.structure.constituencyGroups.title')}
              </div>
            </li>
          {/if}
          <li>
            <div class="flex flex-col items-start">
              <p>{t('adminApp.setup.done.questions')}</p>
              {@render link('AdminAppQuestions', 'adminApp.questions.title')}
            </div>
          </li>
          <li>
            <div class="flex flex-col items-start">
              <p>{t('adminApp.setup.done.contestants')}</p>
              {@render link('AdminAppContestants', 'adminApp.contestants.title')}
            </div>
          </li>
          <li>
            <div class="flex flex-col items-start">
              <p>{t('adminApp.setup.done.privacy')}</p>
              <Button
                href={getRoute.current({ route: 'AdminAppSettingsGroup', group: 'privacy' })}
                class="w-auto"
                text={t('adminApp.settings.groups.privacy.title')}
                icon="next"
                iconPos="right"
                data-testid="admin-setup-next-privacy" />
            </div>
          </li>
        </ol>
        <div class="flex flex-col items-start">
          <p>{t('adminApp.setup.done.workbook')}</p>
          <Button
            href={getRoute.current('AdminAppProjectFile')}
            class="w-auto"
            text={t('adminApp.project.transfer.title')}
            icon="next"
            iconPos="right"
            data-testid="admin-setup-workbook" />
        </div>
      </section>
      <Button
        class="w-auto self-start"
        text={t('adminApp.setup.done.change')}
        onclick={reopen}
        data-testid="admin-setup-change" />
    {:else if setup}
      <SetupWizard
        answers={setup.answers}
        options={data.options}
        again={setup.state === 'again'}
        openForVoters={setup.openForVoters}
        reply={form}
        cancelHref={getRoute.current('AdminAppHome')}
        onCreated={handleCreated}
        focusOnMount={reopened} />
    {/if}
  </div>
</AdminPage>
