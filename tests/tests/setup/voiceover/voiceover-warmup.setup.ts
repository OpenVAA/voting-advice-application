/**
 * Start and stop VoiceOver once before the `voiceover` project's tests.
 *
 * The first VoiceOver start after a while is the slowest: the AppleScript runtime and VoiceOver itself load cold, and Guidepup's start request can time out under load. Taking that start here leaves every test a warm one.
 */

import { voiceOver } from '@guidepup/guidepup';
import { test as setup } from '@playwright/test';

setup('start and stop VoiceOver once', async () => {
  setup.setTimeout(2 * 60 * 1000);
  await voiceOver.start();
  await voiceOver.stop();
});
