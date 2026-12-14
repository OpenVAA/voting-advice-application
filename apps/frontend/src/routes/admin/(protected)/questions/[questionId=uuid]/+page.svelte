<!--@component

# Admin question editor

One question's editor.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';

  const { t } = getAdminContext();
</script>

<MainContent title={t('adminApp.questions.question.untitled')} />
