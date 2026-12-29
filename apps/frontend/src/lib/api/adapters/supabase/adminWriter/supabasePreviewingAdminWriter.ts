import { SupabaseAdminWriter } from './supabaseAdminWriter';
import { previewingClient } from '../utils/programPreviews';
import type { PreviewingAdminWriter } from '#lib/api/base/adminWriter/adminWriter.type.ts';
import type { LatestPreview } from '#lib/api/base/adminWriter/previews.type.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';
import type { PreviewRecord } from '../utils/programPreviews';

/** The Supabase admin writer over a client that previews the writes a program may make. */
export class SupabasePreviewingAdminWriter extends SupabaseAdminWriter implements PreviewingAdminWriter {
  readonly #preview: PreviewRecord;

  /** @param config - As the admin writer's; `client` is the program's own. */
  constructor(config: SupabaseAdapterConfig) {
    const { client, preview } = previewingClient(config.client);
    super({ ...config, client });
    this.#preview = preview;
  }

  get latestPreview(): LatestPreview | undefined {
    return this.#preview.latest;
  }
}
