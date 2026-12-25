<!--@component

# Required mark

The visible marker of a required field, shown after its label. It is hidden from assistive technology, which announces the control's own attribute.

### Usage

```tsx
<label for={id}>{label} {#if required}<RequiredMark />{/if}</label>
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';

  const { t } = getAppContext();
</script>

<span class="small-info font-normal" aria-hidden="true">{t('common.required')}</span>
