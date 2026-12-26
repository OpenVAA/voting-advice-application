<!--@component

# Plan notice

Says of each given feature that the project's plan leaves out that what is set up here has no effect. Shows nothing when the plan leaves out none of them.

### Properties

- `features`: the features that what is set up here belongs to.

### Usage

```tsx
<PlanNotice features={['branding']} />
```
-->

<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { page } from '$app/state';
  import type { PlanNoticeProps } from './PlanNotice.type';

  let { features }: PlanNoticeProps = $props();

  const { t } = getAppContext();

  const withheld = $derived(features.filter((feature) => page.data.withheldFeatures?.includes(feature)));
</script>

{#each withheld as feature (feature)}
  <StatusBanner
    mode="static"
    tone="warning"
    message={t(`adminApp.common.notInPlan.${feature}`)}
    data-testid="plan-notice-{feature}" />
{/each}
