import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { findClips, type ClipMoment } from "@/lib/clip-finder.functions";
import { useScope } from "@/components/channel-scope";
import { useAddTopics, useWorkspace } from "@/hooks/use-workspace";
import { Label } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { nextDateForDay, postingHeatmap, HOUR_BUCKETS } from "@/lib/analytics-derive";

function ScoreChip({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "num rounded-[2px] px-1.5 py-0.5 text-[11px] leading-4",
        value >= 75 ? "bg-lime text-background" : "hair text-muted-foreground",
      )}
      title="Estimated clip strength"
    >
      {value}
    </span>
  );
}

export function FindClipsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { channels } = useScope();
  const { data: workspace } = useWorkspace();
  const addTopics = useAddTopics();
  const run = useServerFn(findClips);

  const [channelId, setChannelId] = useState("");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [moments, setMoments] = useState<ClipMoment[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  if (!open) return null;

  const activeId = channelId || channels[0]?.id || "";
  const heatmap = postingHeatmap(workspace.clips.filter((c) => c.channelId === activeId));

  function reset() {
    setMoments(null);
    setSelected(new Set());
    setError(null);
    setNotice(null);
    setVideoTitle("");
    setLoading(false);
  }

  async function find() {
    if (!activeId) {
      setError("Add a channel first — clips are cut for a specific channel.");
      return;
    }
    if (!url.trim()) {
      setError("Paste the link of a public YouTube video.");
      return;
    }
    setLoading(true);
    setMoments(null);
    setError(null);
    setNotice(null);
    try {
      const res = await run({ data: { channelId: activeId, youtubeUrl: url.trim() } });
      if (!res.ok) {
        setError(res.error);
      } else {
        setMoments(res.moments);
        setVideoTitle(res.videoTitle);
        setNotice(res.notice ?? null);
        setSelected(new Set(res.moments.map((_, i) => i)));
      }
    } catch {
      setError("Finding clips failed. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }

  function toggle(i: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  async function addToSourcing() {
    if (!moments || !activeId) return;
    const picks = moments.filter((_, i) => selected.has(i));
    const target =
      heatmap.best === null ? null : nextDateForDay(new Date(), heatmap.best.day);
    await addTopics.mutateAsync(
      picks.map((m) => ({
        channelId: activeId,
        title: m.title,
        searchTerm: videoTitle || url.trim(),
        hook: m.hook,
        why: m.why,
        score: m.score,
        targetDate: target,
        source: "ai" as const,
        status: "sourcing" as const,
        sourceUrl: url.trim(),
        startTime: m.start_time,
        endTime: m.end_time,
      })),
    );
    onOpenChange(false);
    reset();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
      <div role="dialog" aria-label="Find clips" className="hair bg-surface w-full max-w-[720px]">
        <div className="hair-b flex items-center justify-between px-5 py-4">
          <div>
            <Label>Clip finder</Label>
            <h2 className="display mt-1.5 text-xl font-semibold">Find clips in a video</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              reset();
            }}
            className="text-muted-foreground hover:text-foreground transition-editorial text-[12px] tracking-[0.14em] uppercase"
          >
            Close
          </button>
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-2">
          <div>
            <Label className="mb-2">Channel</Label>
            <select
              value={activeId}
              onChange={(e) => setChannelId(e.target.value)}
              className="hair bg-raised text-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px]"
            >
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.handle} — {c.niche || "no niche set"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label className="mb-2">Source video URL</Label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              className="hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50"
            />
          </div>

          <p className="text-muted-foreground sm:col-span-2 text-[12px] leading-relaxed">
            Public videos only. Cuts are capped at 3 minutes, and the free tier allows 8 hours of
            video analysis per day.
            {heatmap.best
              ? ` Suggested cuts are dated for this channel's strongest slot (${HOUR_BUCKETS[heatmap.best.bucket]?.label ?? ""}).`
              : ""}
          </p>
        </div>

        {loading ? (
          <div className="hair-t p-5">
            <Label className="mb-3">Watching the video</Label>
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="bg-raised h-[38px] w-full animate-pulse" />
              ))}
            </div>
          </div>
        ) : null}

        {error && !loading ? (
          <div className="hair-t p-5">
            <div className="hair flex flex-wrap items-center justify-between gap-3 border-[var(--danger)]/40 p-3">
              <span className="text-danger text-[13px]">{error}</span>
              <button
                type="button"
                onClick={() => void find()}
                className="hair text-foreground transition-editorial hover:bg-raised px-3 py-1.5 text-[12.5px]"
              >
                Retry
              </button>
            </div>
          </div>
        ) : null}

        {moments && !loading ? (
          <div className="hair-t p-5">
            {notice ? <p className="text-muted-foreground mb-3 text-[12px]">{notice}</p> : null}
            <div className="mb-3 flex items-baseline justify-between">
              <Label>
                {moments.length} moments{videoTitle ? ` · ${videoTitle}` : ""}
              </Label>
              <span className="label-xs">{selected.size} selected</span>
            </div>
            <ul className="max-h-[300px] overflow-y-auto">
              {moments.map((m, i) => {
                const on = selected.has(i);
                return (
                  <li key={`${m.start_time}-${i}`}>
                    <button
                      type="button"
                      onClick={() => toggle(i)}
                      className={cn(
                        "hair-b transition-editorial flex w-full items-start gap-3 py-2.5 text-left",
                        on ? "bg-raised" : "hover:bg-raised/60",
                      )}
                    >
                      <span
                        className={cn(
                          "hair mt-0.5 grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[2px]",
                          on && "bg-lime border-[var(--lime)]",
                        )}
                      >
                        {on ? <span className="bg-background h-[7px] w-[7px]" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] leading-snug">{m.title}</span>
                        <span className="text-muted-foreground mt-1 block text-[12px] leading-snug">
                          {m.hook}
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="hair num text-foreground rounded-[2px] px-1.5 py-0.5 text-[11px] leading-4">
                            {m.start_time}–{m.end_time}
                          </span>
                          <span className="text-muted-foreground text-[11px]">{m.seconds}s</span>
                          {m.trimmed ? (
                            <span className="text-muted-foreground text-[11px]">trimmed to 3:00</span>
                          ) : null}
                          <ScoreChip value={m.score} />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="hair-t flex items-center justify-between gap-3 px-5 py-4">
          <span className="text-muted-foreground text-[12px]">
            Selected moments land in Sourcing with their timestamps.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void find()}
              disabled={loading}
              className="hair text-foreground transition-editorial hover:bg-raised px-3.5 py-2 text-[13px] disabled:opacity-50"
            >
              {moments ? "Find again" : "Find clips"}
            </button>
            {moments ? (
              <button
                type="button"
                onClick={() => void addToSourcing()}
                disabled={selected.size === 0 || addTopics.isPending}
                className="bg-lime text-background transition-editorial px-3.5 py-2 text-[13px] font-medium hover:opacity-85 disabled:opacity-40"
              >
                Add {selected.size} to sourcing
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
