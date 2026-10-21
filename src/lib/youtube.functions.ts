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

/**
 * Origin used to build the OAuth redirect URI.
 *
 * Google matches redirect URIs character for character against the list on the
 * OAuth client, so this cannot be derived from the incoming request. Each
 * deployment sets OAUTH_REDIRECT_ORIGIN to its own public origin, and that
 * exact origin + CALLBACK_PATH is registered in Google Cloud.
 */
const FALLBACK_ORIGIN = "https://ourclipyard.space";

/** Returns the bare origin of a URL, or null when it is unusable. */
function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    // Google rejects non-HTTPS redirect URIs except on localhost.
    if (url.protocol !== "https:" && url.hostname !== "localhost") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function oauthOrigin(): string {
  const configured = process.env["OAUTH_REDIRECT_ORIGIN"];
  if (!configured) return FALLBACK_ORIGIN;

  const normalized = normalizeOrigin(configured);
  if (!normalized) {
    console.warn("[youtube] OAUTH_REDIRECT_ORIGIN is not a valid https origin — using fallback");
    return FALLBACK_ORIGIN;
  }
  return normalized;
}


/** Lists connection status for the caller's workspace channels — never any tokens. */
export const listYoutubeConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ConnectionSummary[]> => {
    // The user-scoped client only returns channels in the caller's workspace.
    const { data: channels } = await context.supabase.from("channels").select("id");
    const ids = (channels ?? []).map((row) => row.id);
    if (ids.length === 0) return [];

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("youtube_connections")
      .select(
        "channel_id, google_channel_title, last_synced_at, sync_error, connected_at, has_refresh_token",
      )
      .in("channel_id", ids);

    if (error || !data) return [];
    return data.map((row) => ({
      channelId: row.channel_id,
      isConnected: Boolean(row.has_refresh_token),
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
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();

    if (!channel) {
      return { ok: false, error: "You do not have access to that channel." };
    }

    const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const redirectUri = `${oauthOrigin()}${CALLBACK_PATH}`;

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
      // Both values: always show the account chooser, and still guarantee a
      // refresh token on a repeat authorization.
      prompt: "select_account consent",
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
    const { data: channel } = await context.supabase
      .from("channels")
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) return { ok: false, error: "You do not have access to that channel." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("youtube_connections")
      .delete()
      .eq("channel_id", data.channelId);
    if (error) return { ok: false, error: "Could not disconnect that channel." };
    return { ok: true };
  });

export type RefreshResult =
  | { ok: true; mode: "analytics" | "public" | "feed"; videos: number; notice?: string }
  | { ok: false; error: string };

/**
 * The dashboard's Refresh button: full analytics when the channel is signed in
 * with Google, otherwise public numbers (API key) or the public video feed.
 */
export const refreshYouTube = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => channelInput.parse(data))
  .handler(async ({ data, context }): Promise<RefreshResult> => {
    const { data: channel } = await context.supabase
      .from("channels")
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) return { ok: false, error: "You do not have access to that channel." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: connection } = await supabaseAdmin
      .from("youtube_connections")
      .select("refresh_token")
      .eq("channel_id", data.channelId)
      .maybeSingle();

    if (connection?.refresh_token) {
      const { syncChannel } = await import("@/lib/youtube-sync.server");
      const result = await syncChannel(data.channelId, 30);
      if (result.ok) {
        await supabaseAdmin
          .from("channels")
          .update({ youtube_refreshed_at: new Date().toISOString() })
          .eq("id", data.channelId);
        return { ok: true, mode: "analytics", videos: result.videos ?? 0 };
      }
      // Fall through to public numbers when the Google sign-in has a problem.
    }

    const { refreshYouTubePublic } = await import("@/lib/youtube-public.server");
    const result = await refreshYouTubePublic(data.channelId);
    if (!result.ok) return { ok: false, error: result.error ?? "Refresh failed." };
    return {
      ok: true,
      mode: result.source === "feed" ? "feed" : "public",
      videos: result.videos ?? 0,
      ...(result.notice ? { notice: result.notice } : {}),
    };
  });

const linkInput = z.object({ channelId: z.string().uuid(), url: z.string().trim().min(3).max(300) });

/** Saves a channel's YouTube link (used when its @handle isn't found on YouTube). */
export const saveYouTubeLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => linkInput.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!/(UC[\w-]{22})|@[\w.\-]{3,100}|youtube\.com\/(c|user)\//i.test(data.url)) {
      return { ok: false, error: "That doesn't look like a YouTube channel link." };
    }
    const { data: updated, error } = await context.supabase
      .from("channels")
      .update({ channel_url: data.url, youtube_channel_id: null })
      .eq("id", data.channelId)
      .select("id");
    if (error || !updated?.length) return { ok: false, error: "Could not save that link." };
    return { ok: true };
  });

/** Runs an on-demand analytics sync for one channel. */
export const syncChannelAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => syncInput.parse(data))
  .handler(async ({ data, context }): Promise<SyncResult> => {
    const { data: channel } = await context.supabase
      .from("channels")
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) return { ok: false, error: "You do not have access to that channel." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { syncChannel } = await import("@/lib/youtube-sync.server");

    const { data: connection } = await supabaseAdmin
      .from("youtube_connections")
      .select("id")
      .eq("channel_id", data.channelId)
      .maybeSingle();

    if (!connection) {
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
