import { createFileRoute } from "@tanstack/react-router";
import { InsightsPage } from "@/pages/Insights";

export const Route = createFileRoute("/_authenticated/insights")({
  head: () => ({
    meta: [
      { title: "Insights — Clipyard" },
      {
        name: "description",
        content: "Clip leaderboard, cross-platform comparison and hook library.",
      },
    ],
  }),
  component: InsightsPage,
});
