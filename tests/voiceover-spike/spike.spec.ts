import { voiceOverTest as test } from '@guidepup/playwright';
import { expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

test('VoiceOver reads the fixture heading, button and live region', async ({ page, voiceOver }) => {
  await page.goto(pathToFileURL(path.resolve('fixture.html')).href);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await voiceOver.navigateToWebContent();

  await voiceOver.perform(voiceOver.keyboardCommands.findNextHeading);
  for (let i = 0; i < 6 && !/Move Climate down/i.test(await voiceOver.itemText()); i++) await voiceOver.next();
  await voiceOver.act();
  await expect(page.locator('#live')).toHaveText(/position 2 of 2/);
  await expect
    .poll(async () => (await voiceOver.spokenPhraseLog()).join(' | '), { timeout: 10_000 })
    .toMatch(/position 2 of 2/i);

  const log = await voiceOver.spokenPhraseLog();
  console.log('SPOKEN PHRASE LOG:\n' + log.map((l, i) => `${i}: ${l}`).join('\n'));
  expect(log.join(' | ')).toMatch(/Rank the statements/i);
  expect(log.join(' | ')).toMatch(/Move Climate down/i);
  expect(log.join(' | ')).toMatch(/position 2 of 2/i);
});
