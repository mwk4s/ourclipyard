import { createFileRoute } from "@tanstack/react-router";
import { TikTokDashboard } from "@/pages/TikTokDashboard";

export const Route = createFileRoute("/_authenticated/tiktok")({
  head: () => ({ meta: [{ title: "TikTok — Clipyard" }] }),
  component: TikTokDashboard,
});
