import { createFileRoute } from "@tanstack/react-router";

/** Daily cron target. Refreshes every watched competitor. Requires the shared cron secret. */
export const Route = createFileRoute("/api/public/competitors/sync-all")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { cronAuthorized } = await import("@/lib/access.server");
        if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { syncCompetitor } = await import("@/lib/competitors.server");
        const { data: rows, error } = await supabaseAdmin.from("competitors").select("id");
        if (error) return new Response("Could not list competitors", { status: 500 });

        let synced = 0;
        let failed = 0;
        for (const row of rows ?? []) {
          const result = await syncCompetitor(row.id);
          if (result.ok) synced += 1;
          else failed += 1;
        }
        return Response.json({ synced, failed });
      },
    },
  },
});
