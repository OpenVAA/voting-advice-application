import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Whether a refused upload was refused for want of room: Storage answers every refusal of its policies alike, so the limit is asked for by itself, through `public.storage_has_room` in `400-storage.sql`.
 * @param client - The client the upload was made with.
 * @param projectId - The project the file was for.
 * @param bytes - The size of the file.
 * @returns `true` when the file does not fit in what the project's account may store, `false` when it does or the answer is not known.
 */
export async function storageIsFull(
  client: SupabaseClient<Database>,
  projectId: string,
  bytes: number
): Promise<boolean> {
  try {
    const { data, error } = await client.rpc('storage_has_room', { p_project: projectId, p_bytes: bytes });
    return !error && data === false;
  } catch {
    return false;
  }
}
