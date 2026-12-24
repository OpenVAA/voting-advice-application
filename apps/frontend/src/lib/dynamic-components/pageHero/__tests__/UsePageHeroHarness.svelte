<!--
  Test-only harness: calls `usePageHero` with the hero it is given and shows what it returns, for the helper's tests.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { usePageHero } from '../usePageHero.svelte';
  import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

  let { hero, retainWithin }: { hero?: ResolvedPageHero; retainWithin?: string } = $props();

  const pageHero = usePageHero(() => hero, { retainWithin: untrack(() => retainWithin) });
</script>

<output data-in-figure={pageHero.inFigure}>{pageHero.current?.type ?? 'absent'}</output>
