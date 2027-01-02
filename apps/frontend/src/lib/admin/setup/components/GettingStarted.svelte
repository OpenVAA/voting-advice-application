<!--@component

# Getting started

The steps from an empty project to an open one, as cards that fold. A done step is ticked, and only the first one that is not done is open at first.

- **The setup:** while the project has no content of its own, the first three steps are answered on the cards, each saved on its own and after those before it. Afterwards they are changed on their own pages, which the cards link to.
- **Who answers the questions** is answered on its card once the elections are saved, also in a project with content of its own. The step that collects the answers opens that card.
- **The other steps** follow what the project holds and link to the pages where they are done. A step whose end only the reader can judge has a "Mark as completed" box.
- **Leaving:** answers that are not saved are registered with the Admin App's guard of unsaved changes. Saving the languages loads the page anew, and the answers of the other steps are kept for it in the tab's `sessionStorage`.
- `adminProject_setUp`: An administrator saved the last step of the setup (the arrangement of the constituencies) while it was not yet saved: with how many elections, and how the constituencies are arranged. A later change of a saved setup sends nothing.
- `adminProject_stepMarked`: An administrator marked a step as completed by hand or took the mark away: which step, and whether it is marked.

### Properties

See `GettingStartedProps`.
-->

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
  import { FoldSection } from '#lib/admin/components/foldSection/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { getOfferedFeaturePages, pageRoute } from '#lib/admin/features.ts';
  import { groupOf, mayEditGroup } from '#lib/admin/settings/settingsFields.ts';
  import { registerUnsavedWork } from '#lib/admin/unsaved/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { pageProjectIdOrNull } from '#lib/contexts/utils/pageProject.ts';
  import { servedHref } from '#lib/i18n/routing.ts';
  import { readTabItem, removeTabItem, writeTabItem } from '#lib/utils/tabStorage.ts';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import RegistrationStep from './RegistrationStep.svelte';
  import SetupStepForm from './SetupStepForm.svelte';
  import { isHandMarked, isSetupStep, stepBefore } from '../gettingStarted';
  import { adoptStep, isStepChanged, SETUP_STEPS, SetupAnswersSchema } from '../projectSetup';
  import { RegistrationAnswerSchema, sameRegistration } from '../registration';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { LocaleRouting } from '#lib/i18n/routing.ts';
  import type { Route } from '#lib/routes/index.ts';
  import type { GettingStartedStep, HandMarkedStep } from '../gettingStarted';
  import type { SetupAnswers, SetupStep } from '../projectSetup';
  import type { RegistrationAnswer } from '../registration';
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
    registration: [{ settings: 'access' }],
    constituencyList: [{ route: 'AdminAppConstituencies' }],
    questions: [{ route: 'AdminAppQuestions' }],
    contestants: [
      { route: 'AdminAppContestantList', entityType: 'candidate' },
      { route: 'AdminAppContestantList', entityType: 'organization' }
    ],
    answers: [{ route: 'AdminAppMailings' }],
    look: [{ route: 'AdminAppBranding' }, { route: 'AdminAppTexts' }, { settings: 'privacy' }],
    try: [{ route: 'AdminAppTryApps' }],
    open: [{ settings: 'project' }]
  };

  /** Where the answers are kept while a save of the languages loads the page anew. */
  const draftKey = `adminApp-setup-draft-${pageProjectIdOrNull()}`;
  const registrationDraftKey = `${draftKey}-registration`;

  /** The setup's answers as they are on the page, kept while its cards are folded. */
  let draft = $state<SetupAnswers | null>(
    untrack(() => takeKeptDraft() ?? structuredClone($state.snapshot(data.setup?.answers ?? null)))
  );
  /** Who answers the questions as it is on the page; undefined while it is as it is stored. */
  let registrationDraft = $state.raw<RegistrationAnswer | undefined>(untrack(takeKeptRegistration));
  /** The highest number an election has had since the page was opened. A removed one's is not given again, so that a new election does not take its stored rows. */
  let lastNumber = untrack(() =>
    Math.max(0, ...[data.setup?.answers, draft].flatMap((all) => all?.elections ?? []).map(({ number }) => number))
  );
  /** The cards opened or folded by hand. Without that, only the first step that is not done is open. */
  let openByHand = $state<Record<string, boolean>>({});
  /** What the status line says. It is on the page, empty, before its message, so that the message is read out. */
  let message = $state('');
  /** Whether the page is being loaded anew after a save, which no dialog holds. */
  let leaving = $state(false);
  let marking = $state(false);
  let markFailure = $state.raw<{ text: string } | undefined>();
  /** How many marks were refused; a switch is drawn anew after each, since it holds the value it was turned to. */
  let markFailures = $state(0);

  const steps = $derived(data.steps);
  const next = $derived(steps.find(({ done }) => !done)?.step);
  const doneCount = $derived(steps.filter(({ done }) => done).length);
  const offered = $derived(getOfferedFeaturePages(page.data));
  /** The setup steps whose answers on the page are not saved. */
  const changedSteps = $derived(
    new Set(data.setup && draft ? SETUP_STEPS.filter((step) => isStepChanged(step, data.setup!.answers, draft!)) : [])
  );
  const registrationChanged = $derived(
    !!data.registration &&
      registrationDraft !== undefined &&
      !sameRegistration(registrationDraft, data.registration.answer, {
        types: data.registration.types,
        modes: options.modes
      })
  );
  const changed = $derived(changedSteps.size > 0 || registrationChanged);
  /** Which setup steps are saved as they are on the page. */
  const settled = $derived(
    Object.fromEntries(
      SETUP_STEPS.map((step) => [step, !!data.setup?.saved[step] && !!draft && !changedSteps.has(step)])
    ) as Record<SetupStep, boolean>
  );

  onMount(() => {
    // A save of the languages loads the page anew.
    if (takeOutcome() === 'saved') message = t('adminApp.setup.saved');
    return registerUnsavedWork({
      isDirty: () => changed && !leaving,
      keep: () => document.getElementById(`getting-started-${next}`)?.focus()
    });
  });

  /** Who answers the questions as a save of the languages kept it for this page. It is taken once. */
  function takeKeptRegistration(): RegistrationAnswer | undefined {
    const kept = readTabItem(registrationDraftKey);
    removeTabItem(registrationDraftKey);
    if (!kept) return undefined;
    try {
      return RegistrationAnswerSchema.parse(JSON.parse(kept));
    } catch {
      return undefined;
    }
  }

  /** The answers a save of the languages kept for this page, with the languages as they are now stored. They are taken once. */
  function takeKeptDraft(): SetupAnswers | null {
    const kept = readTabItem(draftKey);
    removeTabItem(draftKey);
    if (!kept || !data.setup) return null;
    try {
      return adoptStep(
        'languages',
        structuredClone($state.snapshot(data.setup.answers)),
        SetupAnswersSchema.parse(JSON.parse(kept))
      );
    } catch {
      return null;
    }
  }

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
      return [
        {
          href: getRoute.current(
            'settings' in link ? { route: 'AdminAppSettings', group: link.settings } : pageRoute(feature)
          ),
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
      if (draft) writeTabItem(draftKey, JSON.stringify(adoptStep('languages', sent, draft)));
      if (registrationDraft !== undefined) writeTabItem(registrationDraftKey, JSON.stringify(registrationDraft));
      window.location.assign(withOutcome(servedHref(page.url.pathname, routing), 'saved'));
      return;
    }
    await refreshAll();
    if (data.setup && draft) draft = adoptStep(step, structuredClone($state.snapshot(data.setup.answers)), draft);
    await moveOn(again);
  }

  async function handleRegistrationSaved(): Promise<void> {
    const again = !!data.registration?.saved;
    await refreshAll();
    registrationDraft = undefined;
    await moveOn(again);
  }

  /** Open the next step once one is saved, and say so for one that had been saved before. */
  async function moveOn(again: boolean): Promise<void> {
    openByHand = {};
    message = again ? t('adminApp.setup.saved') : '';
    await focusNext();
  }

  async function showStep(step: GettingStartedStep): Promise<void> {
    openByHand[step] = true;
    await tick();
    document.getElementById(`getting-started-${step}`)?.focus();
  }

  async function mark(step: HandMarkedStep, done: boolean): Promise<void> {
    if (marking) return;
    marking = true;
    markFailure = undefined;
    const result = await commands.markGettingStartedStep({ step, done });
    if (result.type === 'success') track('adminProject_stepMarked', { step, done });
    else {
      markFailure = { text: t('adminApp.collections.editor.writeFailed') };
      markFailures++;
    }
    await refreshAll();
    marking = false;
    if (result.type === 'success') delete openByHand[step];
    await tick();
    // A card that folded took the switch with it, and a switch disabled meanwhile lost its focus.
    if (!isOpen(step) || document.activeElement === document.body)
      document.getElementById(`getting-started-${step}`)?.focus();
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
  {#if markFailure}
    <StatusBanner
      mode="alert"
      tone="error"
      message={markFailure.text}
      dismissKey={markFailure}
      data-testid="getting-started-mark-failed" />
  {/if}
  <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
  <ol class="gap-md m-0 flex list-none flex-col p-0" role="list">
    {#each steps as { step, done }, index (step)}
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
          class={step === next ? 'border-primary' : done && !unfolded ? 'bg-base-200' : ''}>
          {#snippet lead()}
            <span
              class={[
                'flex size-32 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                done ? 'bg-success text-success-content' : 'bg-base-300'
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
            {#if step === 'registration' && data.registration?.notNominated.length}
              <span class="text-warning text-sm whitespace-nowrap">{t('adminApp.setup.registration.check')}</span>
            {:else if step === next}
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
            {:else if step === 'registration' && data.registration}
              {#if data.registration.types.length === 0 || (data.setup && !settled.elections)}
                <p data-testid="getting-started-step-{step}-waits">
                  {t('adminApp.setup.saveFirst', { step: titleOf('elections') })}
                </p>
              {:else}
                <RegistrationStep
                  data={data.registration}
                  modes={options.modes}
                  answer={registrationDraft === undefined ? data.registration.answer : registrationDraft}
                  onChange={(answer) => (registrationDraft = answer)}
                  settingsHref={linksOf(step)[0]?.href}
                  onSaved={handleRegistrationSaved} />
              {/if}
            {:else}
              <p>
                {#if step === 'registration'}
                  {t('adminApp.setup.noRight')}
                {:else if isSetupStep(step)}
                  {t(data.closed ? 'adminApp.setup.moved' : 'adminApp.setup.noRight')}
                {:else}
                  {t(`adminApp.setup.steps.${step}.text`)}
                {/if}
              </p>
              <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
              <ul class="m-0 flex list-none flex-col items-start p-0" role="list">
                {#each linksOf(step) as { href, text, icon } (href)}
                  <li><Button {href} {text} {icon} /></li>
                {/each}
                {#if step === 'answers' && data.registration}
                  <li>
                    <Button
                      text={t('adminApp.setup.steps.answers.showRegistration')}
                      icon="next"
                      onclick={() => showStep('registration')}
                      data-testid="getting-started-show-registration" />
                  </li>
                {/if}
              </ul>
              {#if isHandMarked(step)}
                {#key markFailures}
                  <Input
                    type="boolean"
                    label={t('adminApp.setup.markCompleted')}
                    value={done}
                    disabled={marking}
                    onChange={(value) => mark(step, !!value)}
                    data-testid="getting-started-step-{step}-mark" />
                {/key}
              {/if}
            {/if}
          </div>
        </FoldSection>
      </li>
    {/each}
  </ol>
</div>
