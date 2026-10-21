import { createFileRoute } from "@tanstack/react-router";

/**
 * Daily cron target. Syncs every channel with a TikTok API connection,
 * staggered so TikTok is not hit in one burst. Requires the shared cron secret.
 */
export const Route = createFileRoute("/api/public/tiktok/sync-all")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { cronAuthorized } = await import("@/lib/access.server");
        if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { readTikTokCredentials, syncTikTokChannel } = await import("@/lib/tiktok.server");
        if (!readTikTokCredentials()) return Response.json({ synced: 0, skipped: "not configured" });

        const { data: connections, error } = await supabaseAdmin
          .from("tiktok_connections")
          .select("channel_id")
          .not("refresh_token", "is", null);
        if (error) return new Response("Could not list connections", { status: 500 });

        let synced = 0;
        let failed = 0;
        for (const [index, row] of (connections ?? []).entries()) {
          if (index > 0) await new Promise((resolve) => setTimeout(resolve, 2000));
          const result = await syncTikTokChannel(row.channel_id);
          if (result.ok) synced += 1;
          else failed += 1;
        }
        return Response.json({ synced, failed });
      },
    },
  },
});
