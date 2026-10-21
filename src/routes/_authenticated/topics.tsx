import { createFileRoute } from "@tanstack/react-router";
import { TopicsPage } from "@/pages/Topics";
import { topicsSearch } from "@/lib/search-params";

export const Route = createFileRoute("/_authenticated/topics")({
  validateSearch: topicsSearch,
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
