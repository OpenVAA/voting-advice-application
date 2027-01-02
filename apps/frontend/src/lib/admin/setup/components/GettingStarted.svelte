<!--@component

# Getting started

The steps from an empty project to an open one, as cards that fold. A done step is ticked, and only the first one that is not done is open at first.

- **The setup:** while the project has no content of its own, the first three steps are answered on the cards, each saved on its own and after those before it. Afterwards they are changed on their own pages, which the cards link to.
- **The other steps** follow what the project holds and link to the pages where they are done. A step whose end only the reader can judge has a "Mark as completed" box.
- **Leaving:** while an answer of the setup is not saved, a navigation away is held by a dialog.
- Each first save of the last setup step sends `adminProject_setUp` with the number of `elections` and the `arrangement`.

### Properties

See `GettingStartedProps`.
-->

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
  import { LeaveDialog } from '#lib/admin/components/dialog/index.ts';
  import { FoldSection } from '#lib/admin/components/foldSection/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { getOfferedFeaturePages, pageRoute } from '#lib/admin/features.ts';
  import { groupOf, mayEditGroup } from '#lib/admin/settings/settingsFields.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { servedHref } from '#lib/i18n/routing.ts';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import SetupStepForm from './SetupStepForm.svelte';
  import { HAND_MARKED_STEPS, isSetupStep, stepBefore } from '../gettingStarted';
  import { adoptStep, isStepChanged, SETUP_STEPS } from '../projectSetup';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { LocaleRouting } from '#lib/i18n/routing.ts';
  import type { Route } from '#lib/routes/index.ts';
  import type { GettingStartedStep, HandMarkedStep } from '../gettingStarted';
  import type { SetupAnswers, SetupStep } from '../projectSetup';
  import type { GettingStartedProps } from './GettingStarted.type';

  let { data, options }: GettingStartedProps = $props();

  // `t`, `getRoute`, `commands` and `track` are stable references.
  const { t, getRoute, commands, track } = getAdminContext();

  /** Where a step is done: a page of the Admin App, or a group of the settings. */
  type StepLink = { route: Route; entityType?: string } | { settings: string };

  const LINKS: Record<GettingStartedStep, ReadonlyArray<StepLink>> = {
    languages: [{ settings: 'languages' }],
    elections: [{ route: 'AdminAppElections' }],
    constituencies: [{ route: 'AdminAppConstituencies' }],
    districts: [{ route: 'AdminAppConstituencies' }],
    questions: [{ route: 'AdminAppQuestions' }],
    contestants: [
      { route: 'AdminAppContestantList', entityType: 'candidate' },
      { route: 'AdminAppContestantList', entityType: 'organization' }
    ],
    answers: [{ route: 'AdminAppMailings' }, { settings: 'access' }],
    look: [{ route: 'AdminAppBranding' }, { route: 'AdminAppTexts' }, { settings: 'privacy' }],
    try: [{ route: 'AdminAppTryApps' }],
    open: [{ settings: 'project' }]
  };

  /** The setup's answers as they are on the page, kept while its cards are folded. */
  let draft = $state<SetupAnswers | null>(untrack(() => structuredClone($state.snapshot(data.setup?.answers ?? null))));
  /** The highest number an election has had since the page was opened. A removed one's is not given again, so that a new election does not take its stored rows. */
  let lastNumber = untrack(() => Math.max(0, ...(data.setup?.answers.elections ?? []).map(({ number }) => number)));
  /** The cards opened or folded by hand. Without that, only the first step that is not done is open. */
  let openByHand = $state<Record<string, boolean>>({});
  /** What the status line says. It is on the page, empty, before its message, so that the message is read out. */
  let message = $state('');
  /** Whether the page is being loaded anew after a save, which no dialog holds. */
  let leaving = $state(false);
  let marking = $state(false);

  const steps = $derived(data.steps);
  const next = $derived(steps.find(({ done }) => !done)?.step);
  const doneCount = $derived(steps.filter(({ done }) => done).length);
  const offered = $derived(getOfferedFeaturePages(page.data));
  /** Which setup steps are saved as they are on the page. */
  const settled = $derived(
    Object.fromEntries(
      SETUP_STEPS.map((step) => [
        step,
        !!data.setup?.saved[step] && !!draft && !isStepChanged(step, data.setup.answers, draft)
      ])
    ) as Record<SetupStep, boolean>
  );
  const changed = $derived(
    !!data.setup && !!draft && SETUP_STEPS.some((step) => isStepChanged(step, data.setup!.answers, draft!))
  );

  onMount(() => {
    // A save of the languages loads the page anew.
    if (takeOutcome() === 'saved') message = t('adminApp.setup.saved');
  });

  function isOpen(step: GettingStartedStep): boolean {
    return openByHand[step] ?? step === next;
  }

  function linksOf(step: GettingStartedStep): Array<{ href: string; text: string; icon: IconName }> {
    return LINKS[step].flatMap((link) => {
      const feature = offered.find((candidate) =>
        'settings' in link
          ? candidate.route === 'AdminAppSettings'
          : candidate.route === link.route && candidate.params?.entityType === link.entityType
      );
      if (!feature) return [];
      if ('settings' in link && !mayEditGroup(groupOf(link.settings)!, page.data.permissions)) return [];
      const href = getRoute.current(pageRoute(feature));
      return [
        {
          href: 'settings' in link ? `${href}?group=${link.settings}` : href,
          text: t(feature.titleKey),
          icon: feature.icon
        }
      ];
    });
  }

  function titleOf(step: GettingStartedStep): string {
    return t(`adminApp.setup.steps.${step}.title`);
  }

  function nextNumber(): number {
    lastNumber += 1;
    return lastNumber;
  }

  async function focusNext(): Promise<void> {
    await tick();
    (document.getElementById(`getting-started-${next}`) ?? document.querySelector<HTMLElement>('main h1'))?.focus();
  }

  async function handleSaved(step: SetupStep, sent: SetupAnswers, routing: LocaleRouting): Promise<void> {
    const again = !!data.setup?.saved[step];
    if (step === 'constituencies' && !again)
      track('adminProject_setUp', { elections: sent.elections.length, arrangement: sent.arrangement! });
    if (step === 'languages') {
      // The page's address and the app's own list of languages may have changed.
      leaving = true;
      window.location.assign(withOutcome(servedHref(page.url.pathname, routing), 'saved'));
      return;
    }
    await refreshAll();
    if (data.setup && draft) draft = adoptStep(step, structuredClone($state.snapshot(data.setup.answers)), draft);
    openByHand = {};
    message = again ? t('adminApp.setup.saved') : '';
    await focusNext();
  }

  async function mark(step: HandMarkedStep, done: boolean): Promise<void> {
    if (marking) return;
    marking = true;
    await commands.markStep({ step, done });
    await refreshAll();
    marking = false;
    delete openByHand[step];
    if (done) document.getElementById(`getting-started-${step}`)?.focus();
  }
</script>

<div class="gap-lg flex w-full flex-col">
  {#if data.setup}
    {@const file = offered.find(({ route }) => route === 'AdminAppProjectFile')}
    {#if file}
      <div class="gap-sm flex flex-col items-center text-center">
        <Button
          class="w-auto"
          href={getRoute.current('AdminAppProjectFile')}
          icon="upload"
          text={t('adminApp.setup.import')}
          data-testid="getting-started-import" />
        <p class="small-info">{t('adminApp.setup.importHint')}</p>
      </div>
    {/if}
  {/if}
  <p role="status" class="text-center" data-testid="getting-started-count">
    {t('adminApp.setup.count', { done: doneCount, total: steps.length })}
  </p>
  <StatusBanner mode="live" tone="success" {message} dismissKey={message} data-testid="getting-started-saved" />
  <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
  <ol class="gap-md m-0 flex list-none flex-col p-0" role="list">
    {#each steps as { step, done, byHand }, index (step)}
      {@const unfolded = isOpen(step)}
      <li>
        <FoldSection
          title={titleOf(step)}
          open={unfolded}
          onToggle={(open) => (openByHand[step] = open)}
          headingId="getting-started-{step}"
          testId="getting-started-step-{step}"
          data-done={done}
          aria-current={step === next ? 'step' : undefined}
          class={step === next ? 'border-primary' : done ? 'bg-base-200' : ''}>
          {#snippet lead()}
            <span
              class={[
                'flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-full text-sm font-bold',
                done ? 'bg-success text-base-100' : 'bg-base-300'
              ]}>
              {#if done}
                <Icon name="check" size="sm" aria-hidden="true" /><span class="sr-only"
                  >{t('adminApp.setup.stepDone')}</span>
              {:else}
                {index + 1}
              {/if}
            </span>
          {/snippet}
          {#snippet marks()}
            {#if step === next}
              <span class="small-info whitespace-nowrap">{t('adminApp.setup.next')}</span>
            {/if}
          {/snippet}
          <div class="gap-md flex flex-col">
            {#if isSetupStep(step) && data.setup && draft}
              {@const before = stepBefore(step, settled)}
              {#if before}
                <p data-testid="getting-started-step-{step}-waits">
                  {t('adminApp.setup.saveFirst', { step: titleOf(before) })}
                </p>
              {:else}
                <SetupStepForm
                  {step}
                  bind:answers={draft}
                  stored={data.setup.answers}
                  saved={data.setup.saved[step]}
                  {options}
                  {nextNumber}
                  onSaved={(sent, routing) => handleSaved(step, sent, routing)} />
              {/if}
            {:else}
              <p>
                {isSetupStep(step)
                  ? t(data.closed ? 'adminApp.setup.moved' : 'adminApp.setup.noRight')
                  : t(`adminApp.setup.steps.${step}.text`)}
              </p>
              <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
              <ul class="m-0 flex list-none flex-col items-start p-0" role="list">
                {#each linksOf(step) as { href, text, icon } (href)}
                  <li><Button {href} {text} {icon} /></li>
                {/each}
              </ul>
              {#if byHand && (HAND_MARKED_STEPS as ReadonlyArray<string>).includes(step)}
                <Input
                  type="boolean"
                  label={t('adminApp.setup.markCompleted')}
                  value={done}
                  disabled={marking}
                  onChange={(value) => mark(step as HandMarkedStep, !!value)}
                  data-testid="getting-started-step-{step}-mark" />
              {/if}
            {/if}
          </div>
        </FoldSection>
      </li>
    {/each}
  </ol>
</div>

<LeaveDialog
  isActive={() => changed && !leaving}
  keep={() => document.getElementById(`getting-started-${next}`)?.focus()}
  title={t('adminApp.components.editorForm.leave.title')}
  confirmLabel={t('adminApp.components.editorForm.leave.confirm')}
  confirmTestId="getting-started-leave-confirm">
  <p>{t('adminApp.components.editorForm.leave.body')}</p>
</LeaveDialog>
