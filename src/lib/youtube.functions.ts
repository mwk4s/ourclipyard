import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const channelInput = z.object({ channelId: z.string().uuid() });
const syncInput = z.object({
  channelId: z.string().uuid(),
  days: z.number().int().min(1).max(365).optional(),
});

export interface ConnectionSummary {
  channelId: string;
  isConnected: boolean;
  googleChannelTitle: string;
  lastSyncedAt: string | null;
  syncError: string | null;
  connectedAt: string;
}

export type StartResult = { ok: true; url: string } | { ok: false; error: string };
export type SimpleResult = { ok: true } | { ok: false; error: string };
export type SyncResult =
  | { ok: true; days: number; videos: number; syncedAt: string }
  | { ok: false; error: string };

/** Stable hosts registered with the Google OAuth client. */
const STABLE_DEV_ORIGIN = "https://project--b5348f79-ec8c-4f84-bef8-5e84cc26469a-dev.lovable.app";

function originFromRequest(): string {
  const request = getRequest();
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const origin = forwardedHost ? `${forwardedProto ?? "https"}://${forwardedHost}` : url.origin;
  // Google only accepts redirect URIs registered on the OAuth client; editor
  // sandbox hosts are not, so fall back to the stable preview host.
  return origin.endsWith(".lovable.app") ? origin : STABLE_DEV_ORIGIN;
}


/** Lists connection status for the caller's channels — never any tokens. */
export const listYoutubeConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ConnectionSummary[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("youtube_connections")
      .select(
        "channel_id, google_channel_title, last_synced_at, sync_error, connected_at, refresh_token",
      )
      .eq("user_id", context.userId);

    if (error || !data) return [];
    return data.map((row) => ({
      channelId: row.channel_id,
      isConnected: Boolean(row.refresh_token),
      googleChannelTitle: row.google_channel_title,
      lastSyncedAt: row.last_synced_at,
      syncError: row.sync_error,
      connectedAt: row.connected_at,
    }));
  });

/** Builds the Google consent URL for one channel, bound to a one-time state. */
export const startYoutubeOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => channelInput.parse(data))
  .handler(async ({ data, context }): Promise<StartResult> => {
    const { readOAuthCredentials, OAUTH_SCOPES, CALLBACK_PATH } = await import(
      "@/lib/youtube-sync.server"
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const creds = readOAuthCredentials();
    if (!creds) {
      return {
        ok: false,
        error: "YouTube connection is not configured yet — add the Google client credentials.",
      };
    }

    const { data: channel } = await context.supabase
      .from("channels")
      .select("id, user_id")
      .eq("id", data.channelId)
      .maybeSingle();

    if (!channel || channel.user_id !== context.userId) {
      return { ok: false, error: "You do not have access to that channel." };
    }

    const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const redirectUri = `${originFromRequest()}${CALLBACK_PATH}`;

    const { error } = await supabaseAdmin.from("youtube_oauth_states").insert({
      state,
      user_id: context.userId,
      channel_id: channel.id,
      redirect_uri: redirectUri,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (error) return { ok: false, error: "Could not start the connection. Try again." };

    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: OAUTH_SCOPES,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    });

    return { ok: true, url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` };
  });

/** Removes a connection row and its stored tokens. */
export const disconnectYoutube = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => channelInput.parse(data))
  .handler(async ({ data, context }): Promise<SimpleResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("youtube_connections")
      .delete()
      .eq("channel_id", data.channelId)
      .eq("user_id", context.userId);
    if (error) return { ok: false, error: "Could not disconnect that channel." };
    return { ok: true };
  });

/** Runs an on-demand analytics sync for one channel. */
export const syncChannelAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => syncInput.parse(data))
  .handler(async ({ data, context }): Promise<SyncResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { syncChannel } = await import("@/lib/youtube-sync.server");

    const { data: connection } = await supabaseAdmin
      .from("youtube_connections")
      .select("id, user_id")
      .eq("channel_id", data.channelId)
      .maybeSingle();

    if (!connection || connection.user_id !== context.userId) {
      return { ok: false, error: "This channel is not connected." };
    }

    const result = await syncChannel(data.channelId, data.days ?? 30);
    if (!result.ok) return { ok: false, error: result.error ?? "Sync failed." };
    return {
      ok: true,
      days: result.days ?? 0,
      videos: result.videos ?? 0,
      syncedAt: result.syncedAt ?? new Date().toISOString(),
    };
  });
