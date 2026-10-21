import { createFileRoute } from "@tanstack/react-router";

function backTo(origin: string, params: Record<string, string>): Response {
  const search = new URLSearchParams(params).toString();
  return new Response(null, { status: 302, headers: { Location: `${origin}/channels?${search}` } });
}

export const Route = createFileRoute("/api/public/tiktok/callback")({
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
          return backTo(origin, { tt: "error", reason: "Access was not granted" });
        }
        if (!code || !state) {
          return backTo(origin, { tt: "error", reason: "Invalid connection response" });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { readTikTokCredentials, postTikTokToken, tokenColumns, fetchTikTokUser, syncTikTokChannel } =
          await import("@/lib/tiktok.server");

        const creds = readTikTokCredentials();
        if (!creds) return backTo(origin, { tt: "error", reason: "TikTok is not configured" });

        const { data: stateRow } = await supabaseAdmin
          .from("tiktok_oauth_states")
          .select("*")
          .eq("state", state)
          .maybeSingle();
        // One-time use: consume immediately, whatever happens next.
        if (stateRow) await supabaseAdmin.from("tiktok_oauth_states").delete().eq("state", state);
        if (!stateRow || Date.parse(stateRow.expires_at) < Date.now()) {
          return backTo(origin, { tt: "error", reason: "Connection request expired" });
        }

        const exchanged = await postTikTokToken({
          client_key: creds.clientKey,
          client_secret: creds.clientSecret,
          code,
          grant_type: "authorization_code",
          redirect_uri: stateRow.redirect_uri,
        });
        if (!exchanged.ok || !exchanged.data.access_token || !exchanged.data.open_id) {
          return backTo(origin, { tt: "error", reason: "Could not complete the connection" });
        }

        const { error } = await supabaseAdmin.from("tiktok_connections").upsert(
          {
            channel_id: stateRow.channel_id,
            user_id: stateRow.user_id,
            open_id: exchanged.data.open_id,
            scopes: exchanged.data.scope ?? "",
            connected_at: new Date().toISOString(),
            ...tokenColumns(exchanged.data),
          },
          { onConflict: "channel_id" },
        );
        if (error) return backTo(origin, { tt: "error", reason: "Could not save the connection" });

        // Make sure an account row exists before the first sync fills it in.
        const { data: account } = await supabaseAdmin
          .from("tiktok_accounts")
          .select("id")
          .eq("channel_id", stateRow.channel_id)
          .maybeSingle();
        if (!account) {
          const user = await fetchTikTokUser(exchanged.data.access_token);
          await supabaseAdmin.from("tiktok_accounts").insert({
            channel_id: stateRow.channel_id,
            user_id: stateRow.user_id,
            handle: user.ok && user.user.display_name ? user.user.display_name : "TikTok",
          });
        }

        try {
          await syncTikTokChannel(stateRow.channel_id);
        } catch {
          console.error("[tiktok] initial sync after connect failed");
        }
        return backTo(origin, { tt: "connected" });
      },
    },
  },
});
