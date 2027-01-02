<!--@component

# Icon with its text

A short piece of information, such as a row's status, as an icon with its text. In a table that has no room for the text the icon stands alone; the text stays its name and its tooltip.

### Properties

- `icon`, `text`: the icon and the text it stands for.
- `description`: more about the text, in the tooltip and to a screen reader only.
- `mode`: when the text is hidden: `auto` in a narrow `AdminTable`, `icon` always, `full` never. Default: `'auto'`
- `tone`: `secondary`, `primary`, `success` or `warning`. Default: `'secondary'`
- Any valid attributes of a `<span>` element.

### Usage

```tsx
<IconText icon="check" text={t('adminApp.common.published')} tone="success" />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { IconTextProps } from './IconText.type';

  let { icon, text, description, mode = 'auto', tone = 'secondary', ...restProps }: IconTextProps = $props();

  const { t } = getAppContext();

  const TONE_CLASS = {
    secondary: 'text-secondary',
    primary: 'text-primary',
    success: 'text-success',
    warning: 'text-warning'
  } as const;
  const TEXT_CLASS = {
    auto: '@max-[60rem]/table:sr-only @min-[60rem]/table:whitespace-nowrap',
    icon: 'sr-only',
    full: ''
  } as const;
</script>

<span
  {...concatClass(restProps, `gap-6 relative inline-flex items-center align-middle text-sm ${TONE_CLASS[tone]}`)}
  title={description ? t('adminApp.components.iconText.titled', { text, description }) : text}>
  <Icon name={icon} size="sm" />
  <span class={TEXT_CLASS[mode]}>{text}</span>
  {#if description}<span class="sr-only">{description}</span>{/if}
</span>
