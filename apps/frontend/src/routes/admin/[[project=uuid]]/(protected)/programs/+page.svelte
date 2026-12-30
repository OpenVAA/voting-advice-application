<!--@component

# The programs that may act for an administrator

- With a program's request, asks whether the program may act for the user, in which projects, and whether it may change their content or only read it, which is what is chosen at first. Says what the program could then do and where the answer is sent, and offers Allow and Don't allow. A single project is chosen at first. Projects that have connected programs switched off are named and cannot be chosen. Allow with no project chosen says so and moves the focus to the first project.
- Beside the buttons, says that an answer is being sent, that it could not be sent, or that it was sent. An answer that was sent takes the buttons away and the focus to the page's heading, since a program that is an installed app opens and leaves this page in place.
- A user whose access is to the whole deployment, or to no project's content, is told why no program can be allowed, and can only refuse.
- With a request that is gone or could not be read, says so.
- Without one, lists the programs the user allows, each with its projects and whether it may change them, the projects that have connected programs switched off named apart, or that it must be connected again because it was allowed without a second factor, and a button that asks first and then removes it. The focus the removal takes away goes to the page's heading, above its outcome.
- Sends `adminProgram_answered` with the `action`: `allow`, with the `access` chosen, or `deny` as the answer is sent, `remove` once a removal has landed.
- The program's name is text of its own choosing, so the page says so, and it wraps anywhere.
- The answer to a request leaves the site for the program's own address.

-->

<script lang="ts">
  import { tick } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { CheckboxGroup } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { joinWords } from '#lib/admin/utils/joinWords.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const uid = $props.id();

  // `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { commands, getRoute, t, track } = ctx;

  const request = $derived(data.request);
  const projects = $derived(data.choice?.type === 'projects' ? data.choice.projects : []);
  const openProjects = $derived(projects.filter(({ programs_on: on }) => on));
  const closedProjects = $derived(projects.filter(({ programs_on: on }) => !on));
  let projectIds = $derived(openProjects.length === 1 ? [openProjects[0].id] : []);
  let mode = $state<'read' | 'change'>('read');
  /** Whether Allow was pressed with no project chosen. */
  let projectsMissing = $state(false);
  /** Whether the last answer could not be given. */
  let answerFailed = $state(false);
  /** Whether the answer was given. */
  let answered = $state(false);
  /** The outcome of the last removal, a new object for each. */
  let removal = $state.raw<{ done: boolean }>();
  let pending = $state(false);

  /** The id of a project's checkbox. */
  function projectFieldId(projectId: string): string {
    return `${uid}-project-${projectId}`;
  }

  /** Answer the program's request and take the answer to the program, or say why it was not given. */
  async function answer(action: 'allow' | 'deny', authorizationId: string): Promise<void> {
    if (pending) return;
    projectsMissing = action === 'allow' && projectIds.length === 0;
    answerFailed = false;
    if (projectsMissing) {
      await tick();
      document.getElementById(projectFieldId(openProjects[0].id))?.focus();
      return;
    }
    pending = true;
    track('adminProgram_answered', action === 'allow' ? { action, access: mode } : { action });
    const result =
      action === 'allow'
        ? await commands.allowProgram({ authorizationId, projectIds, canChange: mode === 'change' })
        : await commands.denyProgram({ authorizationId });
    if (result.type === 'success') {
      answered = true;
      pending = false;
      await tick();
      document.querySelector<HTMLElement>('h1')?.focus();
      window.location.assign(result.data.redirectUrl);
      return;
    }
    // The page finds a request that is gone to be so.
    const gone = result.type === 'failure' && result.data.type === 'gone';
    if (gone) await refreshAll();
    else answerFailed = true;
    pending = false;
    if (gone) await focusHeadingIfLost();
  }

  /** The projects' names as one phrase in the page's language. */
  function namesOf(named: ReadonlyArray<{ name: string }>): string {
    return joinWords(
      named.map(({ name }) => name),
      ctx.locale
    );
  }

  /** Remove a program. Its confirmation and row go away, so the focus moves to the heading unless the user has moved it. */
  async function remove(id: string): Promise<void> {
    const { type } = await commands.removeProgram({ id });
    removal = { done: type === 'success' };
    if (removal.done) track('adminProgram_answered', { action: 'remove' });
    await refreshAll();
    await focusHeadingIfLost();
  }

  /** Move the focus to the heading when what had it has gone from the page. */
  async function focusHeadingIfLost(): Promise<void> {
    await tick();
    const focused = document.activeElement;
    if (!focused || focused === document.body) document.querySelector<HTMLElement>('h1')?.focus();
  }
</script>

{#snippet intro()}
  <p>{t('adminApp.programs.list.intro')}</p>
{/snippet}

{#if request?.type === 'request'}
  <MainContent title={t('adminApp.programs.request.title', { name: request.program.name })} titleClass="wrap-anywhere">
    <p class="font-bold">{t('adminApp.programs.request.caution')}</p>
    <div class="gap-lg my-lg flex w-full flex-col">
      {#if openProjects.length}
        <CheckboxGroup
          legend={t('adminApp.programs.request.projects')}
          options={openProjects.map(({ id, name }) => ({ value: id, label: name, id: projectFieldId(id) }))}
          scrollable={openProjects.length > 10}
          error={projectsMissing && !projectIds.length ? t('adminApp.programs.request.projectsMissing') : undefined}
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
      {:else if !closedProjects.length}
        <p data-testid="programs-not-allowed">
          {t(
            data.choice?.type === 'tooWide'
              ? 'adminApp.programs.request.tooWide'
              : 'adminApp.programs.request.noProjects'
          )}
        </p>
      {/if}
      {#if closedProjects.length}
        <p data-testid="programs-closed">
          {t('adminApp.programs.request.closed', { projects: namesOf(closedProjects) })}
        </p>
      {/if}
    </div>
    {#if openProjects.length}
      <p>{t('adminApp.programs.request.access')}</p>
    {/if}
    <p class="mt-md break-all">{t('adminApp.programs.request.returnsTo', { address: request.returnsTo })}</p>

    {#snippet primaryActions()}
      {#if answerFailed}
        <StatusBanner
          mode="alert"
          tone="error"
          message={t('adminApp.programs.request.failed')}
          focusAfterDismiss={() => document.getElementById(`${uid}-deny`)}
          class="mb-md w-full"
          data-testid="programs-answer-failed" />
      {/if}
      <StatusBanner
        message={pending ? t('common.loading') : answered ? t('adminApp.programs.request.answered') : ''}
        class={pending || answered ? 'mb-md w-full' : 'w-full'}
        data-testid="programs-answer-status" />
      {#if !answered}
        {#if openProjects.length}
          <Button
            onclick={() => void answer('allow', request.authorizationId)}
            variant="main"
            text={t('adminApp.programs.request.allow')}
            data-testid="programs-allow" />
        {/if}
        <Button
          id="{uid}-deny"
          onclick={() => void answer('deny', request.authorizationId)}
          text={t('adminApp.programs.request.deny')}
          data-testid="programs-deny" />
      {/if}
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
      tone={removal?.done ? 'success' : 'error'}
      message={removal === undefined
        ? ''
        : t(removal.done ? 'adminApp.programs.list.removed' : 'adminApp.programs.list.removeFailed')}
      dismissKey={removal}
      data-testid="programs-status" />
    {#if !data.programs}
      <StatusBanner mode="alert" tone="error" message={t('adminApp.programs.list.failed')} />
    {:else if data.programs.length === 0}
      <EmptyState message={t('adminApp.programs.list.empty')} />
    {:else}
      <ul class="gap-md flex w-full max-w-xl flex-col" data-testid="programs-list">
        {#each data.programs as program (program.id)}
          {@const reached = program.access?.projects.filter(({ programs_on: on }) => on) ?? []}
          {@const switchedOff = program.access?.projects.filter(({ programs_on: on }) => !on) ?? []}
          <li class="gap-md flex flex-wrap items-center justify-between wrap-anywhere">
            <div>
              <p class="font-bold">{program.name}</p>
              {#if program.access?.mustAllowAgain && program.access.projects.length}
                <p class="text-sm">{t('adminApp.programs.list.mustAllowAgain')}</p>
              {:else if reached.length}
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
              onConfirm={() => void remove(program.id)}
              class="w-auto max-w-full"
              data-testid="programs-remove" />
          </li>
        {/each}
      </ul>
    {/if}
  </AdminPage>
{/if}
