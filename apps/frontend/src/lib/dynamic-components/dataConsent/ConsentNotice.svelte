<!--
@component Render the sentences of a privacy notice, built by `buildConsentPrompt` or `buildPrivacySections` from the live configuration.

Every sentence is rendered as text with its parameters, never as markup: the parameters carry the controller's name and contact from the deployment's environment.

### Dynamic component

Accesses `AppContext` for the translations.

### Properties

- `parts`: The sentences of a consent prompt, each rendered as one paragraph.
- `sections`: The sections of a privacy page, each rendered as a heading followed by its sentences. Rendered after `parts`.
- `headingLevel`: The level of the section headings. Default: `2`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ConsentNotice parts={buildConsentPrompt(config)?.slice(1)} />
<ConsentNotice sections={buildPrivacySections(config)} headingLevel={3} />
```
-->

<script lang="ts">
  import { getAppContext } from '$lib/contexts/app';
  import { concatClass } from '$lib/utils/components';
  import type { ConsentNoticeProps } from './ConsentNotice.type';

  let { parts, sections, headingLevel = 2, ...restProps }: ConsentNoticeProps = $props();

  const { t } = getAppContext();
</script>

<div {...concatClass(restProps, 'grid gap-md')}>
  {#each parts ?? [] as part, i (i)}
    <p class="my-0">{t(part.key, part.params)}</p>
  {/each}
  {#each sections ?? [] as section (section.id)}
    <svelte:element this={`h${headingLevel}`} class="mt-md mb-0">{t(section.heading)}</svelte:element>
    {#each section.parts as part, i (i)}
      <p class="my-0">{t(part.key, part.params)}</p>
    {/each}
  {/each}
</div>
