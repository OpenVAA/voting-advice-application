/**
 * Seed the `perm-question-video` dataset for the VoiceOver walk of the video player.
 *
 * The same seed as the `data-setup-perm-question-video` project, without its candidate session: the VoiceOver walk is a voter's and runs unauthenticated. Its teardown project runs `perm-question-video.teardown.ts`, so the dataset, its prefix and its teardown accounting stay the perm project's.
 *
 * It replaces the `app_settings` row outside the perm serial chain, so it must never run alongside that chain: the config refuses `PLAYWRIGHT_VOICEOVER` in a run that does not name exactly one project, and the walk runs on a Mac as `yarn test:e2e:voiceover:video`.
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import the perm-question-video dataset for the VoiceOver walk', async () => {
  setup.setTimeout(TIMEOUTS.testMax);
  await setupFromTemplate('perm-question-video', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
