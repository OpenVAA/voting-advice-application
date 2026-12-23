/**
 * `FeatureJobs.svelte` — the per-feature job panel.
 *
 * REGRESSION GUARD. The component must not nested-destructure `jobs: { activeJobsByFeature, pastJobsByFeature }` out of the admin context. Those are read-only PROTOTYPE GETTERS over `$derived.by` (`jobStates.svelte.ts`, exposed that way per its own JSDoc so that reads via `instance.X` re-invoke the getter inside the tracking scope), and `$derived.by` returns a NEW `Map` on every recompute. Destructuring would invoke each getter once at component init and bind the initial empty `Map` to a local, so polling would update the registry and nothing downstream would ever see it — a violation of the Context Destructuring Rule of CLAUDE.md, whose symptom is a panel that never shows past jobs.
 *
 * The test mounts the real component against a fake context whose projections have the same shape as the real ones (prototype getters over `$derived.by`, returning a fresh `Map` per recompute), then updates the registry AFTER mount. A destructured read is frozen at its init value and fails; a `ctx.jobs.X` read inside the tracking scope passes.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_FEATURES } from '#lib/admin/features.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';

const FEATURE: AdminFeature = 'ArgumentCondensation';

function job(id: string, status: JobInfo['status']): JobInfo {
  return {
    id,
    jobType: FEATURE,
    author: 'admin@openvaa.test',
    status,
    progress: status === 'running' ? 0.5 : 1,
    startTime: '2026-08-31T00:00:00.000Z',
    endTime: status === 'running' || status === 'aborting' ? undefined : '2026-08-31T00:05:00.000Z',
    lastActivityTime: '2026-08-31T00:04:30.000Z',
    infoMessages: [],
    warningMessages: [],
    errorMessages: []
  };
}

function isActive(candidate: JobInfo): boolean {
  return candidate.status === 'running' || candidate.status === 'aborting';
}

/**
 * The same reactive shape as `JobStatesProvider`: a private `$state` registry behind read-only prototype getters over `$derived`/`$derived.by`, each of which returns a NEW collection per recompute. That last part is what makes a destructured read go stale, so the fake has to reproduce it rather than hand out a `$state` proxy.
 */
class FakeJobStates {
  #jobs = $state<Array<JobInfo>>([]);
  #pastJobs = $derived(this.#jobs.filter((candidate) => !isActive(candidate)));
  #activeJobsByFeature = $derived.by(() => {
    const map = new Map<AdminFeature, JobInfo | undefined>();
    for (const feature of ADMIN_FEATURES) {
      const found = this.#jobs.find((candidate) => candidate.jobType === feature && isActive(candidate));
      if (found) map.set(feature, found);
    }
    return map;
  });
  #pastJobsByFeature = $derived.by(() => {
    const map = new Map<AdminFeature, Array<JobInfo>>();
    for (const feature of ADMIN_FEATURES) {
      map.set(
        feature,
        this.#pastJobs.filter((candidate) => candidate.jobType === feature)
      );
    }
    return map;
  });

  get activeJobsByFeature() {
    return this.#activeJobsByFeature;
  }
  get pastJobs() {
    return this.#pastJobs;
  }
  get pastJobsByFeature() {
    return this.#pastJobsByFeature;
  }

  /** Stand in for a polling tick: replace the registry with a new array, exactly as `#fetchAndUpdateJobs` does. */
  add(next: JobInfo): void {
    this.#jobs = [...this.#jobs, next];
  }
}

let jobs!: FakeJobStates;

const pageState = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock('$app/state', () => ({ page: pageState }));

const abortJob = vi.fn(async () => undefined);
const abortAllJobs = vi.fn(async () => undefined);

vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t: (key: string) => key,
    getRoute: { current: () => '/admin/argument-condensation' },
    jobs,
    abortJob,
    abortAllJobs
  })
}));

// The abort-job confirm dialog of an active job's details reads the app context for its own `t`.
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t: (key: string) => key, locale: 'en' })
}));

// `Button`, rendered once the past-jobs section has content, reads the component context for its own `t`.
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const FeatureJobs = (await import('./FeatureJobs.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  pageState.data = {};
});

/**
 * Mount the component inside an `$effect.root` so the fake's `$derived` fields settle the way the real provider's do.
 */
function render(showFeatureLink = false): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const stop = $effect.root(() => {
    jobs = new FakeJobStates();
  });
  const component = mount(FeatureJobs, { target, props: { feature: FEATURE, showFeatureLink } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
    stop();
  });
  return target;
}

describe('FeatureJobs.svelte reads the job projections reactively', () => {
  it('shows a past job that arrives AFTER mount', () => {
    const target = render();
    // Nothing yet: the empty-state placeholder is rendered.
    expect(target.textContent).toContain('adminApp.jobs.noPastJobs');

    jobs.add(job('past-1', 'completed'));
    flushSync();

    // The placeholder is gone and the count badge is rendered — the whole point of the section.
    expect(target.textContent).not.toContain('adminApp.jobs.noPastJobs');
    expect(target.textContent).toContain('adminApp.jobs.pastJobs');
    expect(target.querySelector('.badge')?.textContent?.trim()).toBe('1');
  });

  it('clears the no-active-jobs placeholder when an active job arrives AFTER mount', () => {
    const target = render();
    expect(target.textContent).toContain('adminApp.jobs.noActiveJobs');

    jobs.add(job('active-1', 'running'));
    flushSync();

    expect(target.textContent).not.toContain('adminApp.jobs.noActiveJobs');
  });
});

describe('FeatureJobs.svelte link to the feature', () => {
  it('names the link to the feature by its key', async () => {
    const target = render(true);
    const link = target.querySelector<HTMLAnchorElement>('a[href="/admin/argument-condensation"]');
    expect(link?.textContent?.replace(/\s+/g, ' ').trim()).toBe('adminApp.jobs.goToFeature');
    await expectNoAxeViolations(target);
  });

  it('leaves the link out for a disabled feature, and keeps its past jobs', () => {
    pageState.data = { disabledFeatures: ['llm'] };
    const target = render(true);
    jobs.add(job('past-1', 'completed'));
    flushSync();

    expect(target.querySelector('a')).toBeNull();
    expect(target.querySelector('.badge')?.textContent?.trim()).toBe('1');
  });
});
