import { createFileRoute } from "@tanstack/react-router";
import { OverviewPage } from "@/pages/Overview";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview — Clipyard" },
      {
        name: "description",
        content:
          "Subscribers, views and posting pace across every channel you run, in one dense dashboard.",
      },
      { property: "og:title", content: "Overview — Clipyard" },
      {
        property: "og:description",
        content: "Subscribers, views and posting pace across every channel you run.",
      },
    ],
  }),
  component: OverviewPage,
});
