<!--@component

# Suspended notice

While the open project is suspended, says that the apps are closed whatever the settings say, and where to ask why: the deployment's contact address, since a suspension is made by whoever operates it. Shows nothing otherwise. It is a standing condition of the page and is not announced.

### Properties

- Any valid attributes of a `<div>` element.

### Usage

```tsx
<SuspendedNotice />
```
-->

<script lang="ts">
  import { staticSettings } from '@openvaa/app-shared';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { page } from '$app/state';
  import type { SuspendedNoticeProps } from './SuspendedNotice.type';

  let props: SuspendedNoticeProps = $props();

  const { t } = getAppContext();

  const contact = staticSettings.admin.email;
</script>

{#if page.data.projectStatus === 'suspended'}
  <StatusBanner
    {...props}
    mode="static"
    tone="warning"
    message={t('adminApp.common.suspended.message')}
    data-testid="admin-suspended">
    <p>{t('adminApp.common.suspended.contact')} <a class="link" href="mailto:{contact}">{contact}</a></p>
  </StatusBanner>
{/if}
