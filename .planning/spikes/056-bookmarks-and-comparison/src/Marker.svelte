<!-- The app's `AnswerMarker`, which also says whose it is, so that a press on it can open them. -->
<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import { abbreviate } from '#lib/utils/text/abbreviate.ts';
  import { answererName } from '../../../../apps/frontend/src/lib/components/questions/answerer';
  import type { AnswerMarkerProps } from '../../../../apps/frontend/src/lib/components/questions/AnswerMarker.type';

  let { answerer, ...restProps }: AnswerMarkerProps = $props();

  const MAX_INITIALS = 3;

  const name = $derived(answererName(answerer));
  const short = $derived('entity' in answerer ? answerer.entity.shortName : answerer.label);
  const initials = $derived(short && short.length <= MAX_INITIALS ? short : abbreviate(name, { length: MAX_INITIALS }));
  const color = $derived(answerer.color ?? ('entity' in answerer ? answerer.entity.color : undefined));
</script>

<span
  aria-hidden="true"
  title={name}
  data-marker={'entity' in answerer ? answerer.entity.id : undefined}
  style:--marker={color?.normal}
  style:--marker-dark={color?.dark ?? color?.normal}
  {...concatClass(
    restProps,
    `relative grid size-[1.875rem] shrink-0 place-items-center rounded-full leading-none font-bold ${initials.length > 2 ? 'text-[0.625rem]' : 'text-xs'} ${
      color ? 'text-primary-content bg-(--marker) dark:bg-(--marker-dark)' : 'bg-neutral text-neutral-content'
    }`
  )}>
  {initials}
  {#if answerer.commented}
    <span class="bg-primary absolute end-0 top-0 size-4 rounded-full" data-testid="answer-marker-comment"></span>
  {/if}
</span>
