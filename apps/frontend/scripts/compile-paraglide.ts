/**
 * Compiles the Paraglide messages into `src/lib/paraglide/` with the Vite plugin's options, for jobs that need the generated output without a frontend build, and fails when the output holds no message. Run it from `apps/frontend`: `yarn workspace @openvaa/frontend paraglide:compile`.
 */
import { compile } from '@inlang/paraglide-js';
import { assertCompiledMessages } from './i18n/assertCompiledMessages';
import { PARAGLIDE_OPTIONS } from '../paraglide.options';

await compile(PARAGLIDE_OPTIONS);
assertCompiledMessages({ outdir: PARAGLIDE_OPTIONS.outdir, project: PARAGLIDE_OPTIONS.project });
