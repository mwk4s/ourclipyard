import { createFileRoute } from "@tanstack/react-router";
import { OverviewPage } from "@/pages/Overview";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Clipyard" },
      {
        name: "description",
        content:
          "Subscribers, views and posting pace across every channel you run, in one dense dashboard.",
      },
      { property: "og:title", content: "Dashboard — Clipyard" },
      {
        property: "og:description",
        content: "Subscribers, views and posting pace across every channel you run.",
      },
    ],
  }),
  component: OverviewPage,
});
