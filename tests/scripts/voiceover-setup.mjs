#!/usr/bin/env node

/**
 * One-time VoiceOver setup for the `voiceover` E2E project on this Mac.
 *
 * Guidepup keeps the settings VoiceOver runs with in a disk image it mounts on each start, and links them into VoiceOver's preferences folder, `~/Library/Group Containers/group.com.apple.VoiceOver`. macOS lets only a process with Full Disk Access create those links. Once they exist, every later start finds them in place and writes nothing there, so the test runs need no Full Disk Access.
 *
 * So run this once from a terminal or app that has Full Disk Access; the grant can be removed afterwards. Run it again after updating Guidepup or resetting VoiceOver's settings.
 */

import { execFileSync } from 'node:child_process';
import { voiceOver } from '@guidepup/guidepup';

function run(command, args) {
  execFileSync(command, args, { stdio: 'inherit' });
}

run('yarn', ['guidepup', 'setup']);
run('yarn', ['guidepup', 'install']);
run('yarn', ['playwright', 'install', 'webkit']);

console.info("Starting VoiceOver once to link Guidepup's settings into its preferences…");
try {
  await voiceOver.start();
} catch (error) {
  console.error(
    'VoiceOver could not be started. If the cause names a symlink and "operation not permitted", give this terminal or app Full Disk Access, restart it and run this again.'
  );
  throw error;
} finally {
  await voiceOver.stop().catch(() => undefined);
}
console.info('VoiceOver setup complete. Full Disk Access is no longer needed for the test runs.');
