import { createFileRoute } from "@tanstack/react-router";
import { YouTubeDashboard } from "@/pages/YouTubeDashboard";

export const Route = createFileRoute("/_authenticated/youtube")({
  head: () => ({ meta: [{ title: "YouTube — Clipyard" }] }),
  component: YouTubeDashboard,
});
