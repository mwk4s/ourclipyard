import { useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useScope } from "@/components/channel-scope";
import { EmptyWorkspace, Label, PageHeader } from "@/components/ui-kit";
import { useAddTopics } from "@/hooks/use-workspace";
import type { IdeaSearch } from "@/lib/search-params";

const fieldCls =
  "hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-lg px-3 py-3 text-[15px] outline-none focus:border-[var(--lime)]/50";

/** Quick capture: one idea in two taps, made for the phone home-screen shortcut. */
export function IdeaPage() {
  const { channels, scope, loading } = useScope();
  const search = useSearch({ strict: false }) as IdeaSearch;
  const addTopics = useAddTopics();
  const fallback = scope !== "all" ? scope : (channels[0]?.id ?? "");
  const [channelId, setChannelId] = useState(search.channel ?? "");
  const [title, setTitle] = useState("");
  const [hook, setHook] = useState(search.hook ?? "");
  const [link, setLink] = useState("");
  const [saved, setSaved] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const target = channelId || fallback;

  if (!loading && channels.length === 0) {
    return (
      <div>
        <PageHeader title="New idea" />
        <EmptyWorkspace />
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Give the idea a title.");
    if (!target) return setError("Pick a channel.");
    try {
      await addTopics.mutateAsync([
        {
          channelId: target,
          title: title.trim().slice(0, 200),
          searchTerm: "",
          hook: hook.trim(),
          why: "",
          score: 60,
          targetDate: null,
          source: "manual",
          sourceUrl: /^https?:\/\//.test(link.trim()) ? link.trim() : null,
        },
      ]);
      setTitle("");
      setHook("");
      setLink("");
      setSaved((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the idea.");
    }
  }

  return (
    <div className="mx-auto max-w-[520px]">
      <PageHeader title="New idea" meta="Lands in Topics → Idea" />
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <Label>Channel</Label>
          <select value={target} onChange={(e) => setChannelId(e.target.value)} className={fieldCls}>
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.handle}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2">
          <Label>Idea</Label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What's the clip?"
            className={fieldCls}
            autoFocus
            maxLength={200}
          />
        </label>
        <label className="flex flex-col gap-2">
          <Label>Hook (optional)</Label>
          <input
            value={hook}
            onChange={(e) => setHook(e.target.value)}
            placeholder="First three seconds"
            className={fieldCls}
          />
        </label>
        <label className="flex flex-col gap-2">
          <Label>Source link (optional)</Label>
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://…"
            inputMode="url"
            className={fieldCls}
          />
        </label>
        {error ? <p className="text-danger text-[13px]">{error}</p> : null}
        <button
          type="submit"
          disabled={addTopics.isPending}
          className="bg-lime text-white rounded-lg transition-editorial py-3 text-[15px] font-medium hover:opacity-85 disabled:opacity-50"
        >
          {addTopics.isPending ? "Saving…" : "Save idea"}
        </button>
        {saved > 0 ? (
          <p className="text-muted-foreground text-center text-[13px]">
            Saved {saved === 1 ? "" : `${saved} ideas `}— add another, or{" "}
            <Link to="/topics" className="text-lime underline">
              open Topics
            </Link>
            .
          </p>
        ) : null}
      </form>
    </div>
  );
}
