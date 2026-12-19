<!--@component

# Error summary

The field errors of a failed submit, listed above the form: a heading and a link per error that moves focus to the field it names.

- It takes focus when it is mounted, so a screen reader reads its heading and list; it has no live role, which would announce it twice.
- A link moves focus to the field's control and scrolls it into view, rather than only changing the URL's hash.
- With no errors, nothing is rendered.
- Mount it once per failed submit: the caller wraps it in `{#key}` on the submit's result, so each refusal mounts it again and moves focus again.

### Properties

- `errors`: `{ fieldId, message }` per field error, in the order of the form.
- `id`: the base of the heading's id. Default: `$props.id()`
- `focusOnMount`: take focus when mounted. Default: `true`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
{#key form}
  <ErrorSummary errors={fieldErrors} />
{/key}
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { ErrorSummaryProps } from './ErrorSummary.type';

  const { t } = getAppContext();
  const uid = $props.id();

  let { errors, id = uid, focusOnMount = true, ...restProps }: ErrorSummaryProps = $props();

  const headingId = $derived(`${id}-heading`);

  let summary: HTMLDivElement | undefined = $state();

  $effect(() => {
    const element = summary;
    if (!element || !focusOnMount) return;
    tick().then(() => element.focus());
  });

  function moveToField(event: MouseEvent, fieldId: string): void {
    event.preventDefault();
    const field = document.getElementById(fieldId);
    if (!field) return;
    field.focus();
    if (typeof field.scrollIntoView === 'function') field.scrollIntoView({ block: 'center' });
  }
</script>

{#if errors.length > 0}
  <div
    {...concatClass(restProps, 'flex flex-col gap-sm rounded-box border-s-4 border-error bg-base-200 p-md')}
    bind:this={summary}
    role="group"
    tabindex="-1"
    aria-labelledby={headingId}>
    <h2 id={headingId} class="text-md font-bold">{t('adminApp.components.errorSummary.heading')}</h2>
    <ul class="gap-xs flex flex-col">
      {#each errors as error (error.fieldId)}
        <li>
          <a class="link link-primary" href="#{error.fieldId}" onclick={(event) => moveToField(event, error.fieldId)}
            >{error.message}</a>
        </li>
      {/each}
    </ul>
  </div>
{/if}
