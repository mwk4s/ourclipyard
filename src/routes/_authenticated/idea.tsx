import { createFileRoute } from "@tanstack/react-router";
import { IdeaPage } from "@/pages/Idea";
import { ideaSearch } from "@/lib/search-params";

export const Route = createFileRoute("/_authenticated/idea")({
  validateSearch: ideaSearch,
  head: () => ({ meta: [{ title: "New idea — Clipyard" }] }),
  component: IdeaPage,
});
