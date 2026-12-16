<!--@component
# Argument Condensation Page

Page for controlling the argument condensation feature.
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

  let argumentCondensationJob = $derived<JobInfo | undefined>(activeJobsByFeature.get('ArgumentCondensation'));

  ////////////////////////////////////////////////////////////////////////
  // Starting the job
  ////////////////////////////////////////////////////////////////////////

  let selectedOption = $state<'all' | 'selectedQuestions'>('all');
  let selectedElectionId = $state('');
  let status = $state<'idle' | 'loading' | 'success' | 'error' | 'no-selections' | 'no-election'>('idle');

  const uid = $props.id();
  const radioGroupName = `${uid}-question-scope`;

  // Options for the radio group
  const options = [
    {
      value: 'all',
      label: t('adminApp.argumentCondensation.generate.allQuestions')
    },
    {
      value: 'selectedQuestions',
      label: t('adminApp.argumentCondensation.generate.selectedQuestions')
    }
  ] as const;

  let selectedIds = $state<Array<string>>([]);
  let availableQuestions = $state<Array<AnyQuestionVariant>>([]);
  let questionsFailed = $state(false);

  $effect(() => {
    if (selectedElectionId) {
      try {
        const election = ctx.dataRoot.getElection(selectedElectionId);
        availableQuestions = ctx.dataRoot.findQuestions({ type: 'opinion', elections: election });
        questionsFailed = false;
      } catch (err) {
        log.error("[Admin App argument condensation page] The election's questions could not be read.", { err });
        questionsFailed = true;
        availableQuestions = [];
      }
    } else {
      availableQuestions = [];
      questionsFailed = false;
    }
  });

  async function handleSubmit({ cancel }: Parameters<SubmitFunction>[0]) {
    status = 'loading';

    // Check if an election has been selected
    if (!selectedElectionId) {
      status = 'no-election';
      cancel();
      return;
    }

    // Check if any questions have been selected
    if (selectedOption === 'selectedQuestions' && selectedIds.length === 0) {
      status = 'no-selections';
      cancel();
      return;
    }

    // The form will submit to the server action which will:
    // 1. Create a job for tracking progress
    // 2. Run the actual argument condensation
    // 3. Update job progress and messages in real-time
    return async ({ result, update: _update }: { result: ActionResult; update: () => Promise<void> }) => {
      if (result.type === 'error') {
        status = 'error';
      } else if (result.type === 'failure') {
        // SvelteKit returns `failure` for `fail(...)`; treat as error UX-wise
        status = 'error';
      } else if (result.type === 'success') {
        status = 'success';
      } else if (result.type === 'redirect') {
        // Shouldn't happen here, but log if it does
        status = 'success';
      }
      // Don't call update() — prevents default form action behavior (page reload)
    };
  }
</script>

<MainContent title={t('adminApp.argumentCondensation.title')}>
  <div class="flex flex-col items-center">
    <p class="mb-lg max-w-xl text-center">{t('adminApp.argumentCondensation.description')}</p>

    <form
      method="POST"
      class="gap-lg grid w-full max-w-xl"
      use:enhance={handleSubmit}
      data-testid="admin-argument-condensation-form">
      {#if status !== 'loading' && !argumentCondensationJob}
        <FormField
          kind="select"
          id="election-select"
          name="electionId"
          label={t('adminApp.argumentCondensation.generate.selectElection')}
          bind:value={selectedElectionId}
          onchange={() => (selectedIds = [])}
          required>
          <option value="">{t('adminApp.argumentCondensation.generate.selectElectionPlaceholder')}</option>
          {#each ctx.dataRoot.elections as election}
            <option value={election.id}>{election.name}</option>
          {/each}
        </FormField>

        <RadioGroup
          legend={t('adminApp.argumentCondensation.generate.questionType')}
          legendProps={{ class: 'sr-only' }}
          name={radioGroupName}
          {options}
          radioProps={() => ({ disabled: !selectedElectionId })}
          bind:selected={selectedOption} />

        {#if selectedOption === 'selectedQuestions' && selectedElectionId}
          {#if questionsFailed}
            <StatusBanner
              mode="alert"
              tone="error"
              message={t('adminApp.argumentCondensation.generate.loadingQuestionsFailed')} />
          {:else if availableQuestions.length === 0}
            <p class="small-info text-center">
              {t('adminApp.argumentCondensation.generate.noQuestionsForElection')}
            </p>
          {:else}
            <CheckboxGroup
              legend={t('adminApp.argumentCondensation.generate.selectedQuestions')}
              legendClass="sr-only"
              name="questionIds"
              selectAll={{
                label:
                  selectedIds.length === availableQuestions.length
                    ? t('adminApp.argumentCondensation.generate.unselectAll')
                    : t('adminApp.argumentCondensation.generate.selectAll')
              }}
              options={availableQuestions.map((question, i) => ({
                value: question.id,
                label: `${i + 1}: ${question.name}`
              }))}
              bind:selected={selectedIds} />
          {/if}
        {/if}

        <LanguageSelector name="language" />
      {/if}

      <div class="gap-sm flex flex-col items-center">
        <Button
          text={status === 'loading'
            ? t('adminApp.argumentCondensation.generate.buttonLoading')
            : t('adminApp.argumentCondensation.generate.button')}
          type="submit"
          variant="main"
          loading={status === 'loading'}
          disabled={status === 'loading' ||
            !!argumentCondensationJob ||
            !selectedElectionId ||
            (selectedOption === 'selectedQuestions' && selectedIds.length === 0)} />

        {#if !!argumentCondensationJob}
          <p class="text-neutral mt-1 text-xs">{t('adminApp.jobs.alreadyRunning')}</p>
        {/if}
      </div>
    </form>
  </div>

  <!-- Both active and past jobs -->
  {#snippet fullWidth()}
    <div class="mt-8 w-full">
      <div class="mx-auto max-w-4xl px-4">
        <FeatureJobs class="w-full" feature="ArgumentCondensation" showFeatureLink={false} />
      </div>
    </div>
  {/snippet}
</MainContent>
