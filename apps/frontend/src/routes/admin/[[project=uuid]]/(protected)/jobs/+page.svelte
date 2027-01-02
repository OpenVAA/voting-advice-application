<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FeatureJobs } from '#lib/admin/components/jobs/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { ADMIN_FEATURES } from '#lib/admin/features.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';

  ////////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////////

  const ctx = getAdminContext();
  // Stable members: safe to destructure. The job projections are NOT — see below.
  const { t, commands } = ctx;

  ////////////////////////////////////////////////////////////////////////
  // Get jobs
  ////////////////////////////////////////////////////////////////////////

  // `activeJobsByFeature` and `pastJobs` are read-only prototype getters over `$derived`/`$derived.by` (`jobStates.svelte.ts`) that return a new collection on every recompute, so a destructured or aliased read would freeze at its init value. They are read through `ctx.jobs.X` inside the tracking scope, the template reads included, per the Context Destructuring Rule of CLAUDE.md.
  let activeJobsCount = $derived([...ctx.jobs.activeJobsByFeature.values()].filter((j) => !!j).length);

  ////////////////////////////////////////////////////////////////////////
  // Handle aborting jobs
  ////////////////////////////////////////////////////////////////////////

  let cleanupDialog: ConfirmDialog | undefined = $state();

  /** The message of the last failed emergency cleanup, cleared when the next one starts. */
  let abortError = $state<string>();

  // Emergency: abort all running jobs
  async function performEmergencyCleanup() {
    abortError = undefined;
    const { type } = await commands.stopJobs({});
    if (type !== 'success') abortError = t('adminApp.jobs.abortAllFailed');
  }
</script>

<AdminPage
  title={t('adminApp.jobs.title')}
  secondaryActions={[
    {
      label: t('adminApp.jobs.emergencyCleanup'),
      icon: 'warning',
      showLabel: true,
      danger: true,
      onSelect: () => cleanupDialog?.openModal(),
      testId: 'admin-jobs-emergency-cleanup'
    }
  ]}>
  {#if abortError}
    <StatusBanner mode="alert" tone="error" message={abortError} data-testid="admin-jobs-abort-all-failed" />
  {/if}

  <div class="page-wide">
    <div class="card bg-base-100 shadow-xl">
      <div class="card-body">
        <h2 class="card-title text-base-content">{t('adminApp.jobs.systemHealth')}</h2>

        <div
          class="stats sm:stats-horizontal grid-flow-row grid-cols-2 shadow sm:grid-flow-col sm:grid-cols-none"
          data-testid="admin-jobs-stats">
          <div class="stat">
            <div class="stat-title text-secondary">{t('adminApp.jobs.activeJobs')}</div>
            <div class="stat-value {activeJobsCount > 0 ? 'text-primary' : 'text-success'}">{activeJobsCount}</div>
          </div>

          <div class="stat">
            <div class="stat-title text-secondary">{t('adminApp.jobs.successfulJobs')}</div>
            <div class="stat-value text-success">
              {ctx.jobs.pastJobs.filter((job) => job.status === 'completed').length}
            </div>
          </div>

          <div class="stat">
            <div class="stat-title text-secondary">{t('adminApp.jobs.failedJobs')}</div>
            <div class="stat-value text-error">
              {ctx.jobs.pastJobs.filter((job) => job.status === 'failed').length}
            </div>
          </div>

          <div class="stat">
            <div class="stat-title text-secondary">{t('adminApp.jobs.abortedJobs')}</div>
            <div class="stat-value text-warning">
              {ctx.jobs.pastJobs.filter((job) => job.status === 'aborted').length}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="gap-lg flex w-full">
    <!-- Main Content - Features list -->
    <div class="gap-lg page-wide flex w-full flex-col">
      {#each ADMIN_FEATURES as feature}
        <div class="relative">
          <FeatureJobs {feature} />
        </div>
      {/each}
    </div>
  </div>
</AdminPage>

<!-- bind: keep — cleanupDialog is a $state single ref; read in the tool's handler -->
<ConfirmDialog
  bind:this={cleanupDialog}
  destructive
  title={t('adminApp.jobs.confirmAbortAll')}
  confirmLabel={t('adminApp.jobs.emergencyCleanup')}
  onConfirm={performEmergencyCleanup}
  confirmTestId="admin-jobs-emergency-cleanup-confirm" />
