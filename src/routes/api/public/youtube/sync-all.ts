import { createFileRoute } from "@tanstack/react-router";

/**
 * Daily cron target. Syncs every connected channel, staggered so Google is not
 * hit in one burst. Requires the shared cron secret.
 */
export const Route = createFileRoute("/api/public/youtube/sync-all")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["YOUTUBE_SYNC_CRON_SECRET"];
        const provided =
          request.headers.get("x-cron-secret") ??
          request.headers.get("authorization")?.replace("Bearer ", "") ??
          "";

        if (!secret || provided !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { syncChannel } = await import("@/lib/youtube-sync.server");

        const { data: connections, error } = await supabaseAdmin
          .from("youtube_connections")
          .select("channel_id")
          .not("refresh_token", "is", null);

        if (error) return new Response("Could not list connections", { status: 500 });

        let synced = 0;
        let failed = 0;
        for (const [index, row] of (connections ?? []).entries()) {
          if (index > 0) await new Promise((resolve) => setTimeout(resolve, 3000));
          const result = await syncChannel(row.channel_id, 30);
          if (result.ok) synced += 1;
          else failed += 1;
        }

        return Response.json({ synced, failed });
      },
    },
  },
});
