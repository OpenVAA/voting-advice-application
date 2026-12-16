<!--@component
# Question Info Generation Page

Page for controlling the question info generation feature.
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { MainContent } from '#layouts/main/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { FeatureJobs } from '#lib/admin/components/jobs/index.ts';
  import { LanguageSelector } from '#lib/admin/components/languageFeatures/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { enhance } from '$app/forms';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';
  import type { ActionResult, SubmitFunction } from '$app/forms';

  ////////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////////

  // dataRoot is identity-stable (#version-bridge): read `ctx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.
  const ctx = getAdminContext();
  const {
    t,
    jobs: { activeJobsByFeature }
  } = ctx;

  ////////////////////////////////////////////////////////////////////////
  // Get active job
  ////////////////////////////////////////////////////////////////////////

  let questionInfoJob = $derived<JobInfo | undefined>(activeJobsByFeature.get('QuestionInfoGeneration'));

  ////////////////////////////////////////////////////////////////////////
  // Form state
  ////////////////////////////////////////////////////////////////////////

  let selectedOption = $state<'all' | 'selectedQuestions'>('all');
  let selectedElectionId = $state('');
  let status = $state<'idle' | 'loading' | 'success' | 'error'>('idle');

  const uid = $props.id();
  const radioGroupName = `${uid}-question-scope`;

  // Options for the radio group
  const options = [
    {
      value: 'all',
      label: t('adminApp.questionInfo.generate.allQuestions')
    },
    {
      value: 'selectedQuestions',
      label: t('adminApp.questionInfo.generate.selectedQuestions')
    }
  ] as const;

  let selectedQuestionIds = $state<Array<string>>([]);
  let availableQuestions = $state<Array<AnyQuestionVariant>>([]);
  let questionsFailed = $state(false);

  ////////////////////////////////////////////////////////////////////////
  // Generation options state
  ////////////////////////////////////////////////////////////////////////

  let selectedOperations = $state<Array<string>>(['terms', 'infoSections']);
  const operationOptions = [
    { value: 'terms', label: t('adminApp.questionInfo.options.terms') },
    { value: 'infoSections', label: t('adminApp.questionInfo.options.infoSections') }
  ];
  let sectionTopics = $state('');
  let customInstructions = $state('');
  let questionContext = $state('');

  ////////////////////////////////////////////////////////////////////////
  // What keeps the form from being submitted
  ////////////////////////////////////////////////////////////////////////

  const JOB_RUNNING_ID = 'question-info-job-running';
  const NO_ELECTION_ID = 'question-info-no-election';
  const NO_SELECTIONS_ID = 'question-info-no-selections';
  const NO_OPERATIONS_ID = 'question-info-no-operations';

  /** The first condition that keeps the submit disabled, each shown in a sentence the submit is described by. */
  const blocker = $derived.by<'job-running' | 'no-election' | 'no-selections' | 'no-operations' | undefined>(() => {
    if (questionInfoJob) return 'job-running';
    if (!selectedElectionId) return 'no-election';
    if (selectedOption === 'selectedQuestions' && selectedQuestionIds.length === 0) return 'no-selections';
    if (selectedOperations.length === 0) return 'no-operations';
    return undefined;
  });

  const BLOCKER_REASON_IDS = {
    'job-running': JOB_RUNNING_ID,
    'no-election': NO_ELECTION_ID,
    'no-selections': NO_SELECTIONS_ID,
    'no-operations': NO_OPERATIONS_ID
  } as const;

  const blockerReasonId = $derived(blocker ? BLOCKER_REASON_IDS[blocker] : undefined);

  ////////////////////////////////////////////////////////////////////////
  // Available questions
  ////////////////////////////////////////////////////////////////////////

  $effect(() => {
    if (selectedElectionId) {
      try {
        const election = ctx.dataRoot.getElection(selectedElectionId);
        availableQuestions = ctx.dataRoot.findQuestions({ type: 'opinion', elections: election });
        questionsFailed = false;
      } catch (err) {
        log.error("[Admin App question info page] The election's questions could not be read.", { err });
        questionsFailed = true;
        availableQuestions = [];
      }
    } else {
      availableQuestions = [];
      questionsFailed = false;
    }
  });

  ////////////////////////////////////////////////////////////////////////
  // Form handlers
  ////////////////////////////////////////////////////////////////////////

  async function handleSubmit({ cancel }: Parameters<SubmitFunction>[0]) {
    // The submit is disabled while a blocker holds; a submission by other means is cancelled the same way.
    if (blocker) {
      cancel();
      return;
    }

    status = 'loading';

    return async ({ result, update: _update }: { result: ActionResult; update: () => Promise<void> }) => {
      if (result.type === 'error') {
        status = 'error';
      } else if (result.type === 'failure') {
        status = 'error';
      } else if (result.type === 'success') {
        status = 'success';
      } else if (result.type === 'redirect') {
        status = 'success';
      }
      // Don't call update() — prevents default form action behavior (page reload)
    };
  }
</script>

<MainContent title={t('adminApp.questionInfo.title')}>
  <div class="flex flex-col items-center">
    <p class="mb-lg max-w-xl text-center">{t('adminApp.questionInfo.description')}</p>

    <form
      method="POST"
      class="gap-lg grid w-full max-w-xl"
      use:enhance={handleSubmit}
      data-testid="admin-question-info-form">
      <input type="hidden" name="operations" value={selectedOperations.join(',')} />
      <input type="hidden" name="sectionTopics" value={sectionTopics} />
      <input type="hidden" name="customInstructions" value={customInstructions} />
      <input type="hidden" name="questionContext" value={questionContext} />

      <FormField
        kind="select"
        id="electionId"
        name="electionId"
        label={t('adminApp.questionInfo.selectElection')}
        bind:value={selectedElectionId}>
        <!-- An enabled prompt, so that a screen reader does not open the menu on a dimmed item -->
        {#if !selectedElectionId}
          <option value="">{t('adminApp.questionInfo.selectElection')}</option>
        {/if}
        {#each ctx.dataRoot.elections as election}
          <option value={election.id}>{election.name}</option>
        {/each}
      </FormField>

      {#if selectedElectionId}
        <RadioGroup
          legend={t('adminApp.argumentCondensation.generate.questionType')}
          legendProps={{ class: 'sr-only' }}
          name={radioGroupName}
          {options}
          bind:selected={selectedOption} />

        {#if selectedOption === 'selectedQuestions'}
          {#if questionsFailed}
            <StatusBanner mode="alert" tone="error" message={t('adminApp.questionInfo.errorLoadingQuestions')} />
          {:else if availableQuestions.length > 0}
            <CheckboxGroup
              legend={t('adminApp.questionInfo.selectQuestions')}
              name="questionIds"
              scrollable
              options={availableQuestions.map((question, i) => ({
                value: question.id,
                label: `${i + 1}: ${question.name}`
              }))}
              bind:selected={selectedQuestionIds} />
          {:else}
            <p class="small-info">{t('adminApp.questionInfo.noQuestions')}</p>
          {/if}
        {/if}
      {/if}

      <div class="divider"></div>
      <h3 class="text-lg font-bold">{t('adminApp.questionInfo.options.heading')}</h3>

      <LanguageSelector name="language" />

      <CheckboxGroup
        legend={t('adminApp.questionInfo.options.whatToGenerate')}
        options={operationOptions}
        bind:selected={selectedOperations} />

      {#if selectedOperations.includes('infoSections')}
        <FormField
          kind="text"
          id="sectionTopics"
          label={t('adminApp.questionInfo.sectionTopics.label')}
          hint={t('adminApp.questionInfo.sectionTopics.help')}
          placeholder={t('adminApp.questionInfo.sectionTopics.placeholder')}
          bind:value={sectionTopics} />
      {/if}

      <FormField
        kind="textarea"
        id="customInstructions"
        label={t('adminApp.questionInfo.customInstructions.label')}
        hint={t('adminApp.questionInfo.customInstructions.help')}
        placeholder={t('adminApp.questionInfo.customInstructions.placeholder')}
        bind:value={customInstructions} />

      <FormField
        kind="text"
        id="questionContext"
        label={t('adminApp.questionInfo.questionContext.label')}
        hint={t('adminApp.questionInfo.questionContext.help')}
        placeholder={t('adminApp.questionInfo.questionContext.placeholder')}
        bind:value={questionContext} />

      {#if blocker === 'no-election'}
        <StatusBanner
          id={NO_ELECTION_ID}
          mode="static"
          tone="warning"
          message={t('adminApp.questionInfo.validation.noElection')} />
      {:else if blocker === 'no-selections'}
        <StatusBanner
          id={NO_SELECTIONS_ID}
          mode="static"
          tone="warning"
          message={t('adminApp.questionInfo.validation.noQuestions')} />
      {:else if blocker === 'no-operations'}
        <StatusBanner
          id={NO_OPERATIONS_ID}
          mode="static"
          tone="warning"
          message={t('adminApp.questionInfo.validation.noOperations')} />
      {/if}

      <div class="gap-sm flex flex-col items-center">
        <Button
          text={status === 'loading'
            ? t('adminApp.questionInfo.generate.buttonLoading')
            : t('adminApp.questionInfo.generate.button')}
          type="submit"
          variant="main"
          loading={status === 'loading'}
          disabled={status === 'loading' || !!blocker}
          disabledReasonId={blockerReasonId} />

        {#if blocker === 'job-running'}
          <p id={JOB_RUNNING_ID} class="small-info">{t('adminApp.jobs.alreadyRunning')}</p>
        {/if}
      </div>
    </form>
  </div>

  <!-- Both active and past jobs -->
  {#snippet fullWidth()}
    <div class="mt-8 w-full">
      <div class="mx-auto max-w-4xl px-4">
        <FeatureJobs class="w-full" feature="QuestionInfoGeneration" showFeatureLink={false} />
      </div>
    </div>
  {/snippet}
</MainContent>
