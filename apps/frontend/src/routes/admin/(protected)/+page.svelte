<!--@component
# Admin Home Page

Main landing page for admin section showing available tools, and which language mail to the admin is sent in
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';

  const { t, getRoute } = getAppContext();
</script>

<MainContent title={t('adminApp.common.home')}>
  <p class="text-center">{t('adminApp.common.description')}</p>
  <p class="text-center">{t('adminApp.common.mailLanguage')}</p>

  <!-- Could also be dynamic based on the available features -->
  <div class="gap-sm flex flex-col">
    <Button
      href={getRoute.current('AdminAppContestants')}
      text={t('adminApp.contestants.title')}
      icon="list"
      iconPos="left" />

    <Button
      href={getRoute.current('AdminAppPendingTasks')}
      text={t('adminApp.pendingTasks.title')}
      icon="list"
      iconPos="left" />

    <Button
      href={getRoute.current('AdminAppBranding')}
      text={t('adminApp.branding.title')}
      icon="settings"
      iconPos="left" />

    <Button href={getRoute.current('AdminAppJobs')} text="Jobs Monitoring" icon="list" iconPos="left" />

    <Button
      href={getRoute.current('AdminAppArgumentCondensation')}
      text={t('adminApp.argumentCondensation.title')}
      icon="create"
      iconPos="left" />

    <Button
      href={getRoute.current('AdminAppFactorAnalysis')}
      text={t('adminApp.factorAnalysis.title')}
      icon="create"
      iconPos="left"
      disabled />

    <Button
      href={getRoute.current('AdminAppQuestionInfo')}
      text={t('adminApp.questionInfo.title')}
      icon="create"
      iconPos="left" />
  </div>
</MainContent>
