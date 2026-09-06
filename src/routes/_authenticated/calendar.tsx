import { createFileRoute } from "@tanstack/react-router";
import { CalendarPage } from "@/pages/Calendar";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({
    meta: [
      { title: "Calendar — Clipyard" },
      {
        name: "description",
        content: "A dense month and week view of scheduled clip posts across all your channels.",
      },
      { property: "og:title", content: "Calendar — Clipyard" },
      {
        property: "og:description",
        content: "Month and week views of scheduled clip posts across channels.",
      },
    ],
  }),
  component: CalendarPage,
});
