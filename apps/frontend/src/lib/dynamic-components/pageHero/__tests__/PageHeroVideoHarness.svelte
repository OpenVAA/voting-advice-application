<!--
@component A host calling `loadPageHeroVideo` with the hero it is given, for the helper's tests.
-->

<script lang="ts">
  import { loadPageHeroVideo } from '../pageHeroVideo.svelte';
  import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

  let { hero, retainWithin }: { hero?: ResolvedPageHero; retainWithin?: string } = $props();

  loadPageHeroVideo(() => hero, { retainWithin });
</script>
