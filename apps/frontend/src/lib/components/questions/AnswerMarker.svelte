<!--
@component A small disc with the initials of an entity whose answer is shown beside the voter's. It has the entity's colour, or a neutral one when there is none, and a small dot at its corner when the entity has commented on the answer.

The marker is hidden from assistive technology: the component that places it says whose answer it is.

### Properties

- `answerer`: The entity whose answer the marker stands for, with an optional colour and whether the entity has commented on the answer.
- Any valid attributes of a `<span>` element

The marker has the entity's id in `data-marker`, by which a page can tell whose marker was pressed.

### Usage

```tsx
<AnswerMarker answerer={{ entity: candidate }} />
<AnswerMarker answerer={{ entity: candidate, color: { normal: '#1a5fa0' }, commented: true }} />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import { abbreviate } from '#lib/utils/text/abbreviate.ts';
  import type { AnswerMarkerProps } from './AnswerMarker.type';

  let { answerer, ...restProps }: AnswerMarkerProps = $props();

  const MAX_INITIALS = 3;

  const entity = $derived(answerer.entity);
  const initials = $derived(
    entity.shortName && entity.shortName.length <= MAX_INITIALS
      ? entity.shortName
      : abbreviate(entity.name, { length: MAX_INITIALS })
  );
  const color = $derived(answerer.color ?? entity.color);
</script>

<span
  aria-hidden="true"
  title={entity.name}
  data-marker={entity.id}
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
