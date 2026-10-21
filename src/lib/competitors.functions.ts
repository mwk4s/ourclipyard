import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAX_PER_CHANNEL = 5;

const addInput = z.object({
  channelId: z.string().uuid(),
  input: z.string().min(2).max(300),
});
const channelInput = z.object({ channelId: z.string().uuid() });

export type CompetitorResult = { ok: true; title?: string } | { ok: false; error: string };

/** Starts watching a rival YouTube channel for one of the workspace's channels. */
export const addCompetitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => addInput.parse(data))
  .handler(async ({ data, context }): Promise<CompetitorResult> => {
    const { supabase, userId } = context;
    const { data: channel } = await supabase
      .from("channels")
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) return { ok: false, error: "You do not have access to that channel." };

    const { count } = await supabase
      .from("competitors")
      .select("id", { count: "exact", head: true })
      .eq("channel_id", channel.id);
    if ((count ?? 0) >= MAX_PER_CHANNEL) {
      return { ok: false, error: `Up to ${MAX_PER_CHANNEL} competitors per channel — remove one first.` };
    }

    const { resolveYouTubeChannel, syncCompetitor } = await import("@/lib/competitors.server");
    const resolved = await resolveYouTubeChannel(data.input);
    if (!resolved.ok) return resolved;

    const { data: row, error } = await supabase
      .from("competitors")
      .upsert(
        {
          channel_id: channel.id,
          user_id: userId,
          youtube_channel_id: resolved.channel.id,
          title: resolved.channel.title,
          handle: resolved.channel.handle,
          thumbnail_url: resolved.channel.thumbnailUrl,
          uploads_playlist_id: resolved.channel.uploadsPlaylistId,
          subscribers: resolved.channel.subscribers,
        },
        { onConflict: "channel_id,youtube_channel_id" },
      )
      .select("id")
      .single();
    if (error || !row) return { ok: false, error: "Could not save that competitor." };

    await syncCompetitor(row.id);
    return { ok: true, title: resolved.channel.title };
  });

/** Refreshes every competitor of one channel right now. */
export const syncCompetitorsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => channelInput.parse(data))
  .handler(async ({ data, context }): Promise<CompetitorResult> => {
    const { data: rows } = await context.supabase
      .from("competitors")
      .select("id")
      .eq("channel_id", data.channelId);
    const { syncCompetitor } = await import("@/lib/competitors.server");
    let lastError: string | null = null;
    for (const row of rows ?? []) {
      const result = await syncCompetitor(row.id);
      if (!result.ok) lastError = result.error ?? "Sync failed";
    }
    return lastError ? { ok: false, error: lastError } : { ok: true };
  });
