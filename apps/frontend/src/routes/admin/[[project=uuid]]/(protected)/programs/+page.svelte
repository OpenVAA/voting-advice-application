<!--@component

# The programs that may act for an administrator

- With a program's request, asks whether the program may act for the user, in which projects, and whether it may change their content or only read it, which is what is chosen at first. Says what the program could then do and where the answer is sent, and offers Allow and Don't allow. A single project is chosen at first. An answer that could not be given is said above the question.
- A user whose access is to the whole deployment, or to no project's content, is told why no program can be allowed, and can only refuse.
- With a request that is gone or could not be read, says so.
- Without one, lists the programs the user allows, each with its projects and whether it may change them, and a button that asks first and then removes it. The focus the removal takes away goes to the page's heading, above its outcome.
- Sends `adminProgram_answered` with the `action`: `allow` or `deny` as the answer is posted, `remove` once a removal has landed.
- The program's name is text of its own choosing, so the page says so, and it wraps anywhere.
- The answer is an ordinary form post: its redirect leaves the site, which SvelteKit's enhanced forms do not follow.

-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { CheckboxGroup } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const { getRoute, t, track } = getAdminContext();

  const formId = $props.id();
  const request = $derived(data.request);
  const projects = $derived(data.choice?.type === 'projects' ? data.choice.projects : []);
  let projectIds = $derived(projects.length === 1 ? [projects[0].id] : []);
  let mode = $derived(form && 'canChange' in form && form.canChange ? 'change' : 'read');
  const removed = $derived(form && 'removed' in form ? form.removed : undefined);
  const removeForms: Record<string, HTMLFormElement | undefined> = $state({});

  /** The address an answer to the request is posted to. */
  function answerTo(authorizationId: string, action: 'allow' | 'deny'): string {
    return `${getRoute.current('AdminAppPrograms')}?/${action}&authorization_id=${encodeURIComponent(authorizationId)}`;
  }

  // Sent as the form is submitted, because the redirect of an answer leaves the site.
  function trackAnswer({ submitter }: SubmitEvent) {
    const action = submitter?.getAttribute('value');
    if (action === 'allow' || action === 'deny') track('adminProgram_answered', { action });
  }

  // Reads `form` itself, a new object for each reply, so that every removal is counted.
  $effect(() => {
    if (form && 'removed' in form && form.removed) untrack(() => track('adminProgram_answered', { action: 'remove' }));
  });

  /** Follow a removal, whose confirmation and row go away, with the focus on the heading. */
  function submitRemoval() {
    return async ({ update }: { update: () => Promise<void> }) => {
      await update();
      await tick();
      const focused = document.activeElement;
      if (!focused || focused === document.body) document.querySelector<HTMLElement>('h1')?.focus();
    };
  }
</script>

{#snippet intro()}
  <p>{t('adminApp.programs.list.intro')}</p>
{/snippet}

{#if request?.type === 'request'}
  <MainContent title={t('adminApp.programs.request.title', { name: request.program.name })} titleClass="wrap-anywhere">
    {#if form && 'answered' in form}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.programs.request.failed')}
        class="mb-md"
        data-testid="programs-answer-failed" />
    {/if}
    <p class="font-bold">{t('adminApp.programs.request.caution')}</p>
    <form id={formId} method="POST" onsubmit={trackAnswer} class="gap-lg my-lg flex w-full flex-col">
      {#if projects.length}
        <CheckboxGroup
          legend={t('adminApp.programs.request.projects')}
          options={projects.map(({ id, name }) => ({ value: id, label: name }))}
          name="projectId"
          scrollable={projects.length > 10}
          error={form && 'noProjects' in form && !projectIds.length
            ? t('adminApp.programs.request.projectsMissing')
            : undefined}
          bind:selected={projectIds}
          data-testid="programs-projects" />
        <RadioGroup
          legend={t('adminApp.programs.request.mode')}
          name="mode"
          options={[
            { value: 'read', label: t('adminApp.programs.request.read') },
            { value: 'change', label: t('adminApp.programs.request.change') }
          ]}
          bind:selected={mode}
          data-testid="programs-mode" />
      {:else}
        <p data-testid="programs-not-allowed">
          {t(
            data.choice?.type === 'tooWide'
              ? 'adminApp.programs.request.tooWide'
              : 'adminApp.programs.request.noProjects'
          )}
        </p>
      {/if}
    </form>
    {#if projects.length}
      <p>{t('adminApp.programs.request.access')}</p>
    {/if}
    <p class="mt-md break-all">{t('adminApp.programs.request.returnsTo', { address: request.returnsTo })}</p>

    {#snippet primaryActions()}
      {#if projects.length}
        <Button
          type="submit"
          form={formId}
          formaction={answerTo(request.authorizationId, 'allow')}
          value="allow"
          variant="main"
          text={t('adminApp.programs.request.allow')}
          data-testid="programs-allow" />
      {/if}
      <Button
        type="submit"
        form={formId}
        formaction={answerTo(request.authorizationId, 'deny')}
        value="deny"
        text={t('adminApp.programs.request.deny')}
        data-testid="programs-deny" />
    {/snippet}
  </MainContent>
{:else if request}
  <MainContent title={t('adminApp.programs.list.title')}>
    {#if request.type === 'failed'}
      <p data-testid="programs-unreadable">{t('adminApp.programs.request.unreadable')}</p>
    {:else}
      <p data-testid="programs-gone">{t('adminApp.programs.request.gone')}</p>
    {/if}
    {#snippet primaryActions()}
      <Button href={getRoute.current('AdminAppPrograms')} text={t('adminApp.programs.list.title')} />
    {/snippet}
  </MainContent>
{:else}
  <AdminPage title={t('adminApp.programs.list.title')} ingress={data.programs?.length ? intro : undefined}>
    <StatusBanner
      tone={removed ? 'success' : 'error'}
      message={removed === undefined
        ? ''
        : t(removed ? 'adminApp.programs.list.removed' : 'adminApp.programs.list.removeFailed')}
      dismissKey={form}
      data-testid="programs-status" />
    {#if !data.programs}
      <StatusBanner mode="alert" tone="error" message={t('adminApp.programs.list.failed')} />
    {:else if data.programs.length === 0}
      <EmptyState message={t('adminApp.programs.list.empty')} />
    {:else}
      <ul class="gap-md flex w-full max-w-xl flex-col" data-testid="programs-list">
        {#each data.programs as program (program.id)}
          <li class="gap-md flex flex-wrap items-center justify-between wrap-anywhere">
            <div>
              <p class="font-bold">{program.name}</p>
              {#if reached.length}
                <p class="text-sm">
                  {t(
                    program.access?.canChange ? 'adminApp.programs.list.canChange' : 'adminApp.programs.list.canRead',
                    { projects: namesOf(reached) }
                  )}
                </p>
              {/if}
              {#if switchedOff.length}
                <p class="text-sm">{t('adminApp.programs.request.closed', { projects: namesOf(switchedOff) })}</p>
              {/if}
              {#if !program.access?.projects.length}
                <p class="text-sm">{t('adminApp.programs.list.noAccess')}</p>
              {/if}
            </div>
            <ButtonWithConfirmation
              color="warning"
              text={t('adminApp.programs.list.remove', { name: program.name })}
              modalTitle={t('adminApp.programs.list.removeConfirm', { name: program.name })}
              confirmLabel={t('adminApp.programs.list.removeConfirmLabel')}
              onConfirm={() => removeForms[program.id]?.requestSubmit()}
              class="w-auto max-w-full"
              data-testid="programs-remove" />
            <!-- The form holds no button: the confirmation outside it submits it. -->
            <form
              method="POST"
              action="?/remove"
              use:enhance={submitRemoval}
              bind:this={removeForms[program.id]}
              class="hidden">
              <input type="hidden" name="id" value={program.id} />
            </form>
          </li>
        {/each}
      </ul>
    {/if}
  </AdminPage>
{/if}
