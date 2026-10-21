import { createFileRoute } from "@tanstack/react-router";
import { ChannelsPage } from "@/pages/Channels";
import { channelsSearch } from "@/lib/search-params";

export const Route = createFileRoute("/_authenticated/channels")({
  validateSearch: channelsSearch,
  head: () => ({
    meta: [
      { title: "Channels — Clipyard" },
      {
        name: "description",
        content: "Every channel you run: subscribers, 30-day views, weekly posting pace and queue.",
      },
      { property: "og:title", content: "Channels — Clipyard" },
      {
        property: "og:description",
        content: "Subscribers, views and weekly posting pace per channel.",
      },
    ],
  }),
  component: ChannelsPage,
});
