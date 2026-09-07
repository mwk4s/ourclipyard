import { createFileRoute } from "@tanstack/react-router";

function backTo(origin: string, params: Record<string, string>): Response {
  const search = new URLSearchParams(params).toString();
  return new Response(null, {
    status: 302,
    headers: { Location: `${origin}/api/public/youtube/done?${search}` },
  });
}

export const Route = createFileRoute("/api/public/youtube/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const forwardedHost = request.headers.get("x-forwarded-host");
        const origin = forwardedHost
          ? `${request.headers.get("x-forwarded-proto") ?? "https"}://${forwardedHost}`
          : url.origin;

        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");

        if (url.searchParams.get("error")) {
          return backTo(origin, { yt: "error", reason: "Access was not granted" });
        }
        if (!code || !state) {
          return backTo(origin, { yt: "error", reason: "Invalid connection response" });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { readOAuthCredentials, postToken, fetchOwnChannel, OAUTH_SCOPES } = await import(
          "@/lib/youtube-sync.server"
        );

        const creds = readOAuthCredentials();
        if (!creds) {
          return backTo(origin, { yt: "error", reason: "YouTube connection is not configured" });
        }

        const { data: stateRow } = await supabaseAdmin
          .from("youtube_oauth_states")
          .select("state, user_id, channel_id, redirect_uri, expires_at")
          .eq("state", state)
          .maybeSingle();

        // One-time use: consume immediately, whatever happens next.
        if (stateRow) {
          await supabaseAdmin.from("youtube_oauth_states").delete().eq("state", state);
        }

        if (!stateRow || new Date(stateRow.expires_at).getTime() < Date.now()) {
          return backTo(origin, { yt: "error", reason: "Connection request expired" });
        }

        const exchanged = await postToken({
          code,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          redirect_uri: stateRow.redirect_uri,
          grant_type: "authorization_code",
        });

        if (!exchanged.ok || !exchanged.data.access_token) {
          return backTo(origin, { yt: "error", reason: "Could not complete the connection" });
        }

        const own = await fetchOwnChannel(exchanged.data.access_token);
        if (!own.ok) return backTo(origin, { yt: "error", reason: own.error });

        const tokenExpiresAt = new Date(
          Date.now() + (exchanged.data.expires_in ?? 3600) * 1000,
        ).toISOString();

        const { data: existing } = await supabaseAdmin
          .from("youtube_connections")
          .select("id, refresh_token")
          .eq("channel_id", stateRow.channel_id)
          .maybeSingle();

        // Guard against linking the same YouTube account to two workspace
        // channels, which would duplicate the same numbers in both.
        const { data: takenBy } = await supabaseAdmin
          .from("youtube_connections")
          .select("channel_id")
          .eq("user_id", stateRow.user_id)
          .eq("google_channel_id", own.id)
          .neq("channel_id", stateRow.channel_id)
          .maybeSingle();

        if (takenBy) {
          const { data: owner } = await supabaseAdmin
            .from("channels")
            .select("handle")
            .eq("id", takenBy.channel_id)
            .maybeSingle();
          return backTo(origin, {
            yt: "error",
            reason: `That YouTube channel is already connected to ${owner?.handle ?? "another channel"}`,
          });
        }

        const payload = {
          user_id: stateRow.user_id,
          channel_id: stateRow.channel_id,
          google_channel_id: own.id,
          google_channel_title: own.title,
          access_token: exchanged.data.access_token,
          refresh_token: exchanged.data.refresh_token ?? existing?.refresh_token ?? null,
          token_expires_at: tokenExpiresAt,
          scopes: exchanged.data.scope ?? OAUTH_SCOPES,
          connected_at: new Date().toISOString(),
          sync_error: null,
        };

        const { error } = await supabaseAdmin
          .from("youtube_connections")
          .upsert(payload, { onConflict: "channel_id" });

        if (error) {
          console.error("[youtube] failed to store connection");
          return backTo(origin, { yt: "error", reason: "Could not save the connection" });
        }

        // Pull the first 30 days of stats immediately so the channel is not
        // empty when the user lands back on the app.
        try {
          const { syncChannel } = await import("@/lib/youtube-sync.server");
          await syncChannel(stateRow.channel_id, 30);
        } catch {
          console.error("[youtube] initial sync after connect failed");
        }

        return backTo(origin, { yt: "connected", channel: own.title });
      },
    },
  },
});
