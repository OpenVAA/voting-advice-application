<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FeatureJobs } from '#lib/admin/components/jobs/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { ADMIN_FEATURES } from '#lib/admin/features.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';

  ////////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////////

  const ctx = getAdminContext();
  // Stable members: safe to destructure. The job projections are NOT — see below.
  const { t, abortAllJobs } = ctx;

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
    try {
      await abortAllJobs();
    } catch (error) {
      console.error(error);
      abortError = t('adminApp.jobs.abortAllFailed');
    }
  }
</script>

<MainContent title={t('adminApp.jobs.title')}>
  {#if abortError}
    <StatusBanner mode="alert" tone="error" message={abortError} data-testid="admin-jobs-abort-all-failed" />
  {/if}

  {#snippet primaryActions()}
    <div class="flex gap-2">
      <Button
        text={t('adminApp.jobs.emergencyCleanup')}
        color="warning"
        onclick={() => cleanupDialog?.openModal()}
        data-testid="admin-jobs-emergency-cleanup" />
    </div>
    <!-- bind: keep — cleanupDialog is a $state single ref; read in the trigger's handler -->
    <ConfirmDialog
      bind:this={cleanupDialog}
      tone="danger"
      title={t('adminApp.jobs.confirmAbortAll')}
      confirmLabel={t('common.continue')}
      onConfirm={performEmergencyCleanup}
      confirmTestId="admin-jobs-emergency-cleanup-confirm" />
  {/snippet}

  {#snippet fullWidth()}
    <div class="gap-lg flex flex-col">
      <div class="px-1">
        <div class="card bg-base-100 shadow-xl">
          <div class="card-body">
            <h2 class="card-title text-base-content">{t('adminApp.jobs.systemHealth')}</h2>

            <div class="stats stats-horizontal shadow" data-testid="admin-jobs-stats">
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

      <div class="gap-lg flex w-full px-1">
        <!-- Main Content - Features list -->
        <div class="gap-lg flex w-3/4 flex-col">
          {#each ADMIN_FEATURES as feature}
            <div class="relative">
              <FeatureJobs {feature} />
            </div>
          {/each}
        </div>
      </div>
    </div>
  {/snippet}
</MainContent>
