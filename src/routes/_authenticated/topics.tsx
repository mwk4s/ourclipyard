import { createFileRoute } from "@tanstack/react-router";
import { TopicsPage } from "@/pages/Topics";

export const Route = createFileRoute("/_authenticated/topics")({
  head: () => ({
    meta: [
      { title: "Topics — Clipyard" },
      {
        name: "description",
        content: "Plan clip topics from idea to posted on a drag-and-drop board with hook scores.",
      },
      { property: "og:title", content: "Topics — Clipyard" },
      {
        property: "og:description",
        content: "Plan clip topics from idea to posted on a drag-and-drop board.",
      },
    ],
  }),
  component: TopicsPage,
});
