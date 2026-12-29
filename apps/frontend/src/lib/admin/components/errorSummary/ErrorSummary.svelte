<!--@component

# Error summary

The field errors of a failed submit, listed above the form: a heading and a link per error that moves focus to the field it names.

- It takes focus when it is mounted, so a screen reader reads its heading and list; it has no live role, which would announce it twice.
- A link moves focus to the field's control and scrolls it into view, rather than only changing the URL's hash.
- With no errors, nothing is rendered.
- With `folded`, as in a save bar, it is one line: the only error itself, or how many there are and a button that shows them.
- Mount it once per failed submit: the caller wraps it in `{#key}` on the submit's result, so each refusal mounts it again and moves focus again.

### Properties

- `errors`: `{ fieldId, message }` per field error, in the order of the form.
- `id`: the base of the heading's id. Default: `$props.id()`
- `focusOnMount`: take focus when mounted. Default: `true`
- `folded`: whether several errors are folded behind a button. Default: `false`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
{#key form}
  <ErrorSummary errors={fieldErrors} />
{/key}
```
-->

<script lang="ts">
  import { flushSync, tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { reveal } from './reveal';
  import type { ErrorSummaryProps } from './ErrorSummary.type';

  const { t } = getAppContext();
  const uid = $props.id();

  let { errors, id = uid, focusOnMount = true, folded = false, ...restProps }: ErrorSummaryProps = $props();

  const headingId = $derived(`${id}-heading`);

  let open = $state(false);
  const listed = $derived(!folded || open || errors.length === 1);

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
    reveal(field);
    flushSync();
    field.focus();
    if (typeof field.scrollIntoView === 'function') field.scrollIntoView({ block: 'center' });
  }
</script>

{#if errors.length > 0}
  <div
    {...concatClass(
      restProps,
      folded ? 'flex flex-col' : 'flex flex-col gap-sm rounded-box border-s-4 border-error bg-base-200 p-md'
    )}
    bind:this={summary}
    role="group"
    tabindex="-1"
    aria-labelledby={headingId}>
    {#if folded}
      <div class={errors.length === 1 ? 'sr-only' : 'gap-xs flex items-center'}>
        <h2 id={headingId} class="text-md text-error my-0 flex items-center gap-6 font-normal">
          <Icon name="warning" size="sm" />{t('adminApp.components.errorSummary.toFix', { count: errors.length })}
        </h2>
        {#if errors.length > 1}
          <Button
            type="button"
            class="w-auto"
            text={t(open ? 'adminApp.components.errorSummary.hide' : 'adminApp.components.errorSummary.show')}
            aria-expanded={open}
            onclick={() => (open = !open)}
            data-testid="admin-error-summary-toggle" />
        {/if}
      </div>
    {:else}
      <h2 id={headingId} class="text-md font-bold">{t('adminApp.components.errorSummary.heading')}</h2>
    {/if}
    {#if listed}
      <ul class={folded ? 'max-h-[30vh] list-none overflow-y-auto ps-0' : 'gap-xs flex flex-col'}>
        {#each errors as error (error.fieldId)}
          <li>
            <a
              class={folded ? 'link text-error! inline-block py-6' : 'link link-primary'}
              href="#{error.fieldId}"
              onclick={(event) => moveToField(event, error.fieldId)}>{error.message}</a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}
