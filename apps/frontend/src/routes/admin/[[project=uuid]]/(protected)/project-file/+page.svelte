<!--@component

# Admin project file

The whole project moved in one file, an Excel workbook or JSON: its electoral structure, questions and entities. The page says what the file leaves out.
-->

<script lang="ts">
  import { CollectionTransferActions } from '#lib/admin/collections/components/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { PROJECT_TRANSFER } from '#lib/admin/project/projectTransfer.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';

  // `t` is a stable reference.
  const { t } = getAdminContext();

  let status = $state.raw({ text: '' });
</script>

<AdminPage title={t('adminApp.project.transfer.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.project.transfer.intro')}</p>
    <p>{t('adminApp.project.transfer.leftOut')}</p>
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner tone="success" message={status.text} dismissKey={status} data-testid="admin-project-file-status" />
    <div class="gap-md flex flex-wrap items-center justify-center">
      <CollectionTransferActions
        transfer={PROJECT_TRANSFER}
        testId="admin-project-file"
        onDone={(text) => (status = { text })} />
    </div>
  </div>
</AdminPage>
