<!--
@component Displays jobs for a specific admin feature, showing active and past job details.

### Properties

- `feature`: The admin feature to display jobs for.
- `showFeatureLink`: Whether to show the "Go to Feature" link. Default: `true`
- Any valid attributes of a `<section>` element

### Usage

```tsx
<FeatureJobs feature={ADMIN_FEATURE.FactorAnalysis} />
```
-->

<script lang="ts">
  import { ADMIN_FEATURE } from '#lib/admin/features.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { compareDates } from '#lib/utils/sorting.ts';
  import JobDetails from './JobDetails.svelte';
  import type { JobInfo } from '#lib/server/admin/jobs/jobStore.type.ts';
  import type { FeatureJobsProps } from './FeatureJobs.type';

  let { feature, showFeatureLink = true, ...restProps }: FeatureJobsProps = $props();

  ////////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////////

  const ctx = getAdminContext();
  // Stable members: safe to destructure. The job projections are NOT — see below.
  const { getRoute, t } = ctx;

  ////////////////////////////////////////////////////////////////////////
  // Get jobs for feature
  ////////////////////////////////////////////////////////////////////////

  // `activeJobsByFeature` / `pastJobsByFeature` are read-only PROTOTYPE GETTERS over `$derived.by` (`jobStates.svelte.ts`), and `$derived.by` returns a NEW `Map` on every recompute. Destructuring them — as this file did — invokes each getter ONCE at component init and binds the initial empty `Map` to a local, so the polling service updates the registry and nothing here ever sees it: every panel stays frozen at its mount-time value. Read them through `ctx.jobs.X` inside the tracking scope instead, per CLAUDE.md § Context Destructuring Rule. `ctx.jobs` itself is a plain instance field whose reference never changes; the reactive edge is the getter on it, which is why the read has to reach that far and no further.
  const activeJob: JobInfo | undefined = $derived(ctx.jobs.activeJobsByFeature.get(feature));
  const pastJobs: Array<JobInfo> = $derived(
    (ctx.jobs.pastJobsByFeature.get(feature) ?? []).sort((a, b) => compareDates(b.startTime, a.startTime))
  );

  ////////////////////////////////////////////////////////////////////////
  // Show or hide past jobs
  ////////////////////////////////////////////////////////////////////////

  /**
   * Control past jobs visibility (default closed)
   */
  let pastOpen = $state(false);

  function togglePast() {
    pastOpen = !pastOpen;
  }
</script>

<section {...concatClass(restProps, 'card w-full max-w-full bg-base-100 shadow-lg border border-base-300')}>
  <div class="card-body space-y-8 overflow-hidden p-6">
    <!-- Feature Header -->
    <div class="flex items-center justify-between gap-4">
      <h2 class="card-title text-primary flex-1">
        {t(`adminApp.jobs.features.${feature}.title`)}
      </h2>
      {#if showFeatureLink}
        <div class="flex-shrink-0">
          <Button
            text="Go to Feature"
            variant="secondary"
            href={getRoute.current(ADMIN_FEATURE[feature].route)}
            icon="create"
            iconPos="right"
            class="btn-sm" />
        </div>
      {/if}
    </div>

    <!-- Active Jobs Section -->
    <div class="space-y-4">
      <h3 class="border-base-300 text-base-content border-b pb-3 text-lg font-semibold">
        {t('adminApp.jobs.activeJobs')}
      </h3>
      {#if !activeJob}
        <div class="border-base-300 bg-base-200/30 rounded-lg border-2 border-dashed py-8 text-center">
          <div class="text-base-content/60">
            <div class="text-sm">{t('adminApp.jobs.noActiveJobs')}</div>
          </div>
        </div>
      {/if}

      {#if activeJob && activeJob.status === 'running'}
        <JobDetails job={activeJob} />
      {:else if activeJob && activeJob.status === 'aborting'}
        <JobDetails job={activeJob} />
      {/if}
    </div>

    <!-- Past Jobs Section -->
    <div class="border-base-300 space-y-4 border-t-2 pt-4">
      <div class="space-y-3">
        <h3 class="text-base-content text-lg font-semibold">
          {t('adminApp.jobs.pastJobs')}
          {#if pastJobs.length > 0}
            <span class="badge badge-neutral badge-sm ml-2">{pastJobs.length}</span>
          {/if}
        </h3>
        {#if pastJobs.length > 0}
          <div class="flex justify-end">
            <Button
              text={pastOpen ? t('adminApp.jobs.hidePastJobs') : t('adminApp.jobs.showPastJobs')}
              variant="secondary"
              class="btn-sm"
              onclick={togglePast} />
          </div>
        {/if}
      </div>

      {#if pastJobs.length === 0}
        <div class="border-base-300 bg-base-200/30 rounded-lg border-2 border-dashed py-8 text-center">
          <div class="text-base-content/60">
            <div class="text-sm">{t('adminApp.jobs.noPastJobs')}</div>
          </div>
        </div>
      {:else if pastOpen}
        <div class="border-base-300 bg-base-200/50 w-full rounded-lg border p-4">
          <div class="max-h-80 w-full space-y-4 overflow-x-hidden overflow-y-auto">
            {#each pastJobs as job (job.id)}
              <div class="bg-base-100 w-full rounded-lg p-1 shadow-sm">
                <JobDetails {job} />
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
</section>
