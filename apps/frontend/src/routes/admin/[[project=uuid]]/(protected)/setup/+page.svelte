<!--@component

# Admin project setup

The wizard that sets an empty project up. Once it has, the page is loaded anew, because its address and the app's own language list may have changed; it then says so and lists what to do next, and the answers can still be changed. A project with content of its own has no wizard. Each setup that lands sends `adminProject_setUp` with the number of `elections` and the `area`.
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
  import type { SetupAnswers } from '#lib/admin/setup/projectSetup.ts';
  import type { SetupReply } from '#lib/admin/setup/setupReply.type.ts';
  import type { Route } from '#lib/routes/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `t`, `getRoute` and `track` are stable references.
  const { t, getRoute, track } = getAdminContext();

  /** Whether the page was loaded anew after a setup, and shows what to do next in place of the wizard. */
  let done = $state(false);
  onMount(() => {
    done = takeOutcome() === 'created';
  });

  const setup = $derived(data.setup);
  const area = $derived(setup && setup.state !== 'closed' ? setup.answers.area : null);

  const nextSteps = $derived<Array<{ text: TranslationKey; links: Array<{ route: Route; title: TranslationKey }> }>>([
    ...(area === 'single'
      ? []
      : [
          {
            text: 'adminApp.setup.done.constituencies' as const,
            links: [
              { route: 'AdminAppConstituencies' as const, title: 'adminApp.structure.constituencies.title' as const },
              {
                route: 'AdminAppConstituencyGroups' as const,
                title: 'adminApp.structure.constituencyGroups.title' as const
              }
            ]
          }
        ]),
    {
      text: 'adminApp.setup.done.questions',
      links: [{ route: 'AdminAppQuestions', title: 'adminApp.questions.title' }]
    },
    {
      text: 'adminApp.setup.done.contestants',
      links: [{ route: 'AdminAppContestants', title: 'adminApp.contestants.title' }]
    }
  ]);

  function handleCreated({ elections, area }: SetupAnswers, href: string): void {
    track('adminProject_setUp', { elections: elections.length, area: area! });
    window.location.assign(withOutcome(href, 'created'));
  }
</script>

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
      message={done ? t('adminApp.setup.done.message') : ''}
      data-testid="admin-setup-done" />
    {#if setup?.state === 'closed'}
      <p data-testid="admin-setup-closed">{t('adminApp.setup.closed')}</p>
      <Button href={getRoute.current('AdminAppHome')} text={t('adminApp.common.home')} icon="previous" iconPos="left" />
    {:else if setup && done}
      <section class="gap-md flex flex-col">
        <h2 class="text-lg font-bold">{t('adminApp.setup.done.next')}</h2>
        <ol class="gap-lg ps-lg flex list-decimal flex-col">
          {#each nextSteps as { text, links } (text)}
            <li>
              <div class="flex flex-col items-start">
                <p>{t(text)}</p>
                {#if text === 'adminApp.setup.done.constituencies' && area === 'nested'}
                  <p>{t('adminApp.setup.done.nested')}</p>
                {/if}
                {#each links as { route, title } (route)}
                  <Button href={getRoute.current(route)} class="w-auto" text={t(title)} icon="next" iconPos="right" />
                {/each}
              </div>
            </li>
          {/each}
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
        onclick={() => (done = false)}
        data-testid="admin-setup-change" />
    {:else if setup}
      <SetupWizard
        answers={setup.answers}
        options={data.options}
        again={setup.state === 'again'}
        openForVoters={setup.openForVoters}
        reply={form as SetupReply | null}
        cancelHref={getRoute.current('AdminAppHome')}
        onCreated={handleCreated} />
    {/if}
  </div>
</AdminPage>
