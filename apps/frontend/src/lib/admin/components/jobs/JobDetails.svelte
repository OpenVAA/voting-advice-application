<!--
@component Displays detailed information about a job, including its status, progress, and messages.

### Properties

- `job`: The job information to display.
- Any valid attributes of an `<article>` element

### Usage

```tsx
<JobDetails job={jobInfo} />
```
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { InfoMessages, ProgressBar, WarningMessages } from '#lib/components/controller/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { JobInfo, JobStatus } from '#lib/server/admin/jobs/jobStore.type.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { JobDetailsProps } from './JobDetails.type';

  let { job, ...restProps }: JobDetailsProps = $props();

  ////////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////////

  // `abortJob` and `t` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { abortJob, t } = ctx;

  ////////////////////////////////////////////////////////////////////////
  // Handle messages
  ////////////////////////////////////////////////////////////////////////

  let messagesOpen: boolean | undefined = $state(undefined);
  let lastJobId: string | undefined = $state(undefined);

  // Toggle messages when job changes
  $effect(() => {
    if (job && job.id !== lastJobId) {
      messagesOpen = job.status === 'running' || job.status === 'aborting';
      lastJobId = job.id;
    }
  });

  function toggleMessages() {
    messagesOpen = !messagesOpen;
  }

  ////////////////////////////////////////////////////////////////////////
  // Aborting
  ////////////////////////////////////////////////////////////////////////

  let abortDialog: ConfirmDialog | undefined = $state();

  /** The message of the last failed abort, cleared when the next one starts. */
  let abortError = $state<string>();

  async function handleAbortJob() {
    if (job.status !== 'running') return;
    abortError = undefined;
    try {
      await abortJob({
        jobId: job.id,
        reason: `Admin aborted this ${job.jobType.toLowerCase()} process`
      });
    } catch (error) {
      console.error(error);
      abortError = t('adminApp.jobs.abortJobFailed');
    }
  }

  ////////////////////////////////////////////////////////////////////////
  // Helpers
  ////////////////////////////////////////////////////////////////////////

  const STATUS_KEYS: Record<JobStatus, TranslationKey> = {
    running: 'adminApp.jobs.status.running',
    aborting: 'adminApp.jobs.status.aborting',
    completed: 'adminApp.jobs.status.completed',
    failed: 'adminApp.jobs.status.failed',
    aborted: 'adminApp.jobs.status.aborted'
  };

  function formatJobDuration(job: JobInfo): string {
    if (!job.endTime) return t('adminApp.jobs.notAvailable');
    const duration = new Date(job.endTime).getTime() - new Date(job.startTime).getTime();
    const minutes = Math.floor(duration / 60000);
    const seconds = Math.floor((duration % 60000) / 1000);
    return t('adminApp.jobs.durationValue', { minutes, seconds });
  }

  const startTime = $derived(
    new Intl.DateTimeFormat(ctx.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(job.startTime))
  );

  const abortingProgress = $derived(new Intl.NumberFormat(ctx.locale, { style: 'percent' }).format(job.progress));
</script>

<!-- TODO: improve. it's not a pretty sight. . -->
<article {...concatClass(restProps, 'card w-full max-w-full bg-base-100 shadow-lg border border-base-300')}>
  <div class="card-body overflow-hidden p-6">
    <!-- Header with status and actions -->
    <div class="mb-4 flex items-start justify-between">
      <div class="flex items-center gap-3">
        <span
          class="badge badge-lg font-medium {job.status === 'completed'
            ? 'badge-success'
            : job.status === 'failed'
              ? 'badge-error'
              : job.status === 'aborted' || job.status === 'aborting'
                ? 'badge-warning'
                : 'badge-info'}">
          {t(STATUS_KEYS[job.status])}
        </span>
        <div class="text-base-content/70 text-sm">
          {t('adminApp.jobs.jobId', { id: job.id.slice(0, 8) })}
        </div>
      </div>

      {#if job.status === 'running'}
        <Button text={t('adminApp.jobs.abortJob')} color="warning" onclick={() => abortDialog?.openModal()} />
      {/if}
    </div>

    <!-- Outside the running branch, so a job that stops running while the dialog is open does not unmount it. -->
    <!-- bind: keep — abortDialog is a $state single ref; read in the trigger's handler -->
    <ConfirmDialog
      bind:this={abortDialog}
      tone="danger"
      title={t('adminApp.jobs.confirmAbortJob', {
        feature: t(`adminApp.jobs.features.${job.jobType}.title`)
      })}
      confirmLabel={t('common.continue')}
      onConfirm={handleAbortJob} />

    {#if abortError}
      <StatusBanner mode="alert" tone="error" message={abortError} class="mb-4" />
    {/if}

    <!-- Job metadata in a clean grid -->
    <div class="mb-4 grid grid-cols-1 gap-4 md:grid-cols-3">
      <div class="flex flex-col">
        <span class="text-base-content/60 text-xs font-medium tracking-wide uppercase"
          >{t('adminApp.jobs.author')}</span>
        <span class="mt-1 text-sm font-medium">{job.author}</span>
      </div>
      <div class="flex flex-col">
        <span class="text-base-content/60 text-xs font-medium tracking-wide uppercase"
          >{t('adminApp.jobs.started')}</span>
        <time class="mt-1 text-sm font-medium" datetime={job.startTime}>{startTime}</time>
      </div>
      {#if job.endTime}
        <div class="flex flex-col">
          <span class="text-base-content/60 text-xs font-medium tracking-wide uppercase"
            >{t('adminApp.jobs.duration')}</span>
          <span class="mt-1 text-sm font-medium">{formatJobDuration(job)}</span>
        </div>
      {/if}
    </div>

    <!-- Progress / Aborting states -->
    {#if job.status === 'running'}
      <ProgressBar progress={job.progress} label={t('adminApp.jobs.progress')} color="primary" size="md" />
    {:else if job.status === 'aborting'}
      <div class="mb-4">
        <div class="mb-2 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="loading loading-spinner loading-sm text-warning"></span>
            <span class="text-warning text-sm font-medium">{t('adminApp.jobs.aborting')}</span>
          </div>
          <span class="text-base-content/60 text-xs">{abortingProgress}</span>
        </div>
        <ProgressBar progress={job.progress} label="" showPercentage={false} color="accent" size="md" />
        <div class="text-base-content/70 mt-2 text-xs">
          {t('adminApp.jobs.abortingInfo')}
        </div>
      </div>
    {/if}

    <!-- Messages toggle -->
    <div class="border-base-300 flex items-center justify-end border-t pt-2">
      <Button
        text={messagesOpen ? t('adminApp.jobs.hideMessages') : t('adminApp.jobs.showMessages')}
        variant="secondary"
        onclick={toggleMessages} />
    </div>

    <!-- Messages section -->
    {#if messagesOpen}
      <div class="border-base-300 mt-4 space-y-4 border-t pt-4">
        <WarningMessages warnings={job.warningMessages} errors={job.errorMessages} />
        <InfoMessages messages={job.infoMessages} />
      </div>
    {/if}
  </div>
</article>
