<!--@component

# Unsaved work guard

The Admin App's one guard of unsaved changes: while any work registered with `registerUnsavedWork` is dirty, a navigation away is held and a dialog asks whether to leave without saving. A `FormActions` with `dirty` registers itself, so a form with a save bar needs nothing more.

Render it once, in the layout of the protected Admin pages.

### Usage

```tsx
<UnsavedWorkGuard />
```
-->

<script lang="ts">
  import { LeaveDialog } from '#lib/admin/components/dialog/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { discardUnsavedWork, hasUnsavedWork, keepUnsavedWork } from './unsavedWork.svelte';

  const { t } = getComponentContext();
</script>

<LeaveDialog
  isActive={hasUnsavedWork}
  keep={keepUnsavedWork}
  onDiscard={discardUnsavedWork}
  title={t('adminApp.components.editorForm.leave.title')}
  confirmLabel={t('adminApp.components.editorForm.leave.confirm')}
  confirmTestId="admin-unsaved-leave-confirm">
  <p>{t('adminApp.components.editorForm.leave.body')}</p>
</LeaveDialog>
