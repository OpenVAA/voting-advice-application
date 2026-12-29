<!--
@component The line that shows where a dragged row would land. `class` places it in the closest positioned ancestor.
-->

<script lang="ts">
  import { cn } from '#lib/utils/components.ts';
  import type { DropCueProps } from './DropCue.type';

  let { class: position }: DropCueProps = $props();
</script>

<span
  class={cn('bg-primary pointer-events-none absolute inset-x-0 z-4 h-4 rounded-full', position)}
  aria-hidden="true"
  data-testid="drop-cue"></span>
