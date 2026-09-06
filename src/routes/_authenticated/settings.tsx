import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/pages/Settings";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Clipyard" },
      {
        name: "description",
        content: "Account details, YouTube connection, AI provider and workspace defaults.",
      },
      { property: "og:title", content: "Settings — Clipyard" },
      {
        property: "og:description",
        content: "Account, YouTube connection, AI provider and defaults.",
      },
    ],
  }),
  component: SettingsPage,
});
