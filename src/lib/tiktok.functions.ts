import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { EmbedInfo } from "@/lib/tiktok.server";

const lookupInput = z.object({ url: z.string().min(10).max(500) });
const channelInput = z.object({ channelId: z.string().uuid() });

export type LookupResult = { ok: true; info: EmbedInfo } | { ok: false; error: string };
export type TikTokStartResult = { ok: true; url: string } | { ok: false; error: string };
export type TikTokSimpleResult = { ok: true; videos?: number } | { ok: false; error: string };

/** Fetches a public TikTok video's title, author, thumbnail and posting time. */
export const lookupTikTokPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => lookupInput.parse(data))
  .handler(async ({ data }): Promise<LookupResult> => {
    const { lookupTikTokEmbed } = await import("@/lib/tiktok.server");
    return lookupTikTokEmbed(data.url);
  });

function appOrigin(): string {
  const configured = process.env["OAUTH_REDIRECT_ORIGIN"];
  try {
    if (configured) return new URL(configured).origin;
  } catch {
    // fall through to the production domain
  }
  return "https://ourclipyard.space";
}

/** Builds the TikTok consent URL for one channel, bound to a one-time state. */
export const startTikTokOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => channelInput.parse(data))
  .handler(async ({ data, context }): Promise<TikTokStartResult> => {
    const { readTikTokCredentials, TIKTOK_SCOPES, TIKTOK_CALLBACK_PATH } = await import(
      "@/lib/tiktok.server"
    );
    const creds = readTikTokCredentials();
    if (!creds) {
      return {
        ok: false,
        error: "TikTok auto-sync isn't set up yet — add the TikTok app keys in Vercel first.",
      };
    }

    const { data: channel } = await context.supabase
      .from("channels")
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) return { ok: false, error: "You do not have access to that channel." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const redirectUri = `${appOrigin()}${TIKTOK_CALLBACK_PATH}`;
    const { error } = await supabaseAdmin.from("tiktok_oauth_states").insert({
      state,
      user_id: context.userId,
      channel_id: channel.id,
      redirect_uri: redirectUri,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (error) return { ok: false, error: "Could not start the connection. Try again." };

    const params = new URLSearchParams({
      client_key: creds.clientKey,
      scope: TIKTOK_SCOPES,
      response_type: "code",
      redirect_uri: redirectUri,
      state,
    });
    return { ok: true, url: `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}` };
  });

/** Pulls fresh TikTok numbers for one connected channel. */
export const syncTikTokNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => channelInput.parse(data))
  .handler(async ({ data, context }): Promise<TikTokSimpleResult> => {
    const { data: channel } = await context.supabase
      .from("channels")
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) return { ok: false, error: "You do not have access to that channel." };

    const { syncTikTokChannel } = await import("@/lib/tiktok.server");
    const result = await syncTikTokChannel(data.channelId);
    if (!result.ok) return { ok: false, error: result.error ?? "TikTok sync failed." };
    return { ok: true, ...(result.videos === undefined ? {} : { videos: result.videos }) };
  });

/** Drops the stored TikTok tokens; manual tracking keeps working. */
export const disconnectTikTok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => channelInput.parse(data))
  .handler(async ({ data, context }): Promise<TikTokSimpleResult> => {
    const { data: channel } = await context.supabase
      .from("channels")
      .select("id")
      .eq("id", data.channelId)
      .maybeSingle();
    if (!channel) return { ok: false, error: "You do not have access to that channel." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("tiktok_connections").delete().eq("channel_id", data.channelId);
    await supabaseAdmin
      .from("tiktok_accounts")
      .update({ source: "manual", sync_error: null })
      .eq("channel_id", data.channelId);
    return { ok: true };
  });

/** Which channels have a live TikTok API connection (no tokens returned). */
export const listTikTokConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<string[]> => {
    const { data: channels } = await context.supabase.from("channels").select("id");
    const ids = (channels ?? []).map((row) => row.id);
    if (ids.length === 0) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("tiktok_connections")
      .select("channel_id, refresh_token")
      .in("channel_id", ids);
    return (data ?? []).filter((row) => Boolean(row.refresh_token)).map((row) => row.channel_id);
  });
