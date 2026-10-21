import { createFileRoute } from "@tanstack/react-router";

/**
 * Weekly cron target (Mondays). Rebuilds pattern insights and recalibrates
 * predicted scores per channel, staggered so Gemini is not hit in one burst,
 * then posts last week's summary to Discord. Requires the shared cron secret.
 */
export const Route = createFileRoute("/api/public/insights/weekly")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["YOUTUBE_CRON_TOKEN"];
        const provided =
          request.headers.get("x-cron-secret") ??
          request.headers.get("authorization")?.replace("Bearer ", "") ??
          "";

        if (!secret || provided !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { analyzeChannel, calibrateChannel } = await import("@/lib/insights.server");

        // Channels without a workspace are leftovers nobody can see; skip them.
        const { data: channels, error } = await supabaseAdmin
          .from("channels")
          .select("id, user_id")
          .not("workspace_id", "is", null);
        if (error) return new Response("Could not list channels", { status: 500 });

        let analysed = 0;
        let skipped = 0;
        let calibrated = 0;

        for (const [index, row] of (channels ?? []).entries()) {
          if (index > 0) await new Promise((resolve) => setTimeout(resolve, 3000));
          const outcome = await analyzeChannel(row.user_id, row.id, false);
          if (outcome.ok && outcome.findings > 0) analysed += 1;
          else skipped += 1;
          const result = await calibrateChannel(row.user_id, row.id);
          calibrated += result.scored;
        }

        const { sendWeeklyReport } = await import("@/lib/alerts.server");
        const reported = await sendWeeklyReport();

        return Response.json({ analysed, skipped, calibrated, reported });
      },
    },
  },
});
