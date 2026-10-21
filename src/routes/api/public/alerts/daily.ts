import { createFileRoute } from "@tanstack/react-router";

/**
 * Daily cron target, run after the syncs. Sends Discord alerts for viral
 * clips, channels behind pace (Thursdays) and failed syncs.
 */
export const Route = createFileRoute("/api/public/alerts/daily")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { cronAuthorized } = await import("@/lib/access.server");
        if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
        const { runDailyAlerts } = await import("@/lib/alerts.server");
        return Response.json(await runDailyAlerts());
      },
    },
  },
});
