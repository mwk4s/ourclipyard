import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { generateTopics, type Suggestion } from "@/lib/topics.functions";
import { useScope } from "@/components/channel-scope";
import { useAddTopics, useWorkspace } from "@/hooks/use-workspace";
import { ChannelDot, Chip, Label } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/format";
import { readModelPreference } from "@/lib/ai-preferences";
import { findSimilar, type SimilarMatch } from "@/lib/text-match";
import { nextDateForDay, postingHeatmap } from "@/lib/analytics-derive";

const TONES = ["Punchy", "Analytical", "Deadpan", "Hype", "Documentary"] as const;

function ScoreChip({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "num rounded-[2px] px-1.5 py-0.5 text-[11px] leading-4",
        value >= 75 ? "bg-lime text-background" : "hair text-muted-foreground",
      )}
      title="Estimated hook strength"
    >
      {value}
    </span>
  );
}

export function GenerateTopicsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { channels } = useScope();
  const addTopics = useAddTopics();
  const run = useServerFn(generateTopics);
  const { data: workspace } = useWorkspace();

  const [channelId, setChannelId] = useState<string>("");
  const [keywords, setKeywords] = useState("");
  const [tone, setTone] = useState<string>(TONES[0]);
  const [count, setCount] = useState(8);
  const [ground, setGround] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Suggestion[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  if (!open) return null;

  const activeId = channelId || channels[0]?.id || "";
  const channel = channels.find((c) => c.id === activeId);
  const existingTitles = workspace.topics
    .filter((t) => t.channelId === activeId)
    .map((t) => t.title);
  const heatmap = postingHeatmap(workspace.clips.filter((c) => c.channelId === activeId));

  /** A close match to something already on the board, or null. */
  function similarTo(title: string): SimilarMatch | null {
    return findSimilar(title, existingTitles, 0.6);
  }

  /** The channel's strongest weekday, once there is enough data to know it. */
  function preferredDate(suggested: string): string {
    if (heatmap.best === null) return suggested;
    const base = new Date(`${suggested}T00:00:00`);
    if (Number.isNaN(base.getTime())) return suggested;
    return nextDateForDay(base, heatmap.best.day);
  }

  function reset() {
    setResults(null);
    setSelected(new Set());
    setLoading(false);
    setError(null);
    setNotice(null);
  }

  async function generate() {
    if (!activeId) {
      setError("Add a channel first — the suggestions are built from its niche and audience.");
      return;
    }
    setLoading(true);
    setResults(null);
    setError(null);
    setNotice(null);
    try {
      const res = await run({
        data: {
          channelId: activeId,
          extraKeywords: keywords.trim() || undefined,
          tone,
          count,
          ground,
          model: readModelPreference(),
        },
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setNotice(res.notice ?? null);
        setResults(res.topics);
        // Near-duplicates stay unchecked — the user decides, nothing is blocked.
        setSelected(
          new Set(
            res.topics
              .map((t, i) => (similarTo(t.title) ? -1 : i))
              .filter((i) => i >= 0),
          ),
        );
      }
    } catch {
      setError("Topic generation failed. Try again in a moment.");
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

  async function addToBoard() {
    if (!results || !activeId) return;
    const picks = results.filter((_, i) => selected.has(i));
    await addTopics.mutateAsync(
      picks.map((t) => ({
        channelId: activeId,
        title: t.title,
        searchTerm: t.search_term,
        hook: t.hook,
        why: t.why,
        score: t.score,
        targetDate: preferredDate(t.suggested_date),
        source: "ai" as const,
      })),
    );
    onOpenChange(false);
    reset();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
      <div
        role="dialog"
        aria-label="Generate topics"
        className="hair bg-surface w-full max-w-[720px]"
      >
        <div className="hair-b flex items-center justify-between px-5 py-4">
          <div>
            <Label>AI topic generation</Label>
            <h2 className="display mt-1.5 text-xl font-semibold">Generate topics</h2>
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
            <Label className="mb-2">Tone</Label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="hair bg-raised text-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px]"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <Label className="mb-2">Niche / keywords</Label>
            <input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder={`e.g. ${(channel?.niche || "clips").toLowerCase()}, weekly recaps`}
              className="hair bg-raised text-foreground placeholder:text-muted-foreground w-full rounded-[2px] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--lime)]/50"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="mb-2 flex items-baseline justify-between">
              <Label>Number of topics</Label>
              <span className="num text-[15px]">{count}</span>
            </div>
            <input
              type="range"
              min={4}
              max={12}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="accent-lime w-full"
            />
          </div>

          <div className="sm:col-span-2 flex items-start justify-between gap-4">
            <div>
              <Label>Ground in trending data</Label>
              <p className="text-muted-foreground mt-1 text-[12px]">
                Searches the live web and this week's trending videos before writing ideas.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={ground}
              onClick={() => setGround((v) => !v)}
              className={cn(
                "hair transition-editorial mt-0.5 h-[18px] w-[34px] shrink-0 rounded-[2px] p-[2px]",
                ground ? "bg-lime border-[var(--lime)]" : "bg-raised",
              )}
            >
              <span
                className={cn(
                  "block h-[12px] w-[12px] transition-editorial",
                  ground ? "bg-background translate-x-[16px]" : "bg-muted-foreground translate-x-0",
                )}
              />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="hair-t p-5">
            <Label className="mb-3">Generating</Label>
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
                onClick={() => void generate()}
                className="hair text-foreground transition-editorial hover:bg-raised px-3 py-1.5 text-[12.5px]"
              >
                Retry
              </button>
            </div>
          </div>
        ) : null}

        {results && !loading ? (
          <div className="hair-t p-5">
            {notice ? (
              <p className="text-muted-foreground mb-3 text-[12px]">{notice}</p>
            ) : null}
            <div className="mb-3 flex items-baseline justify-between">
              <Label>{results.length} suggestions</Label>
              <span className="label-xs">{selected.size} selected</span>
            </div>
            <ul className="max-h-[300px] overflow-y-auto">
              {results.map((t, i) => {
                const on = selected.has(i);
                const similar = similarTo(t.title);
                return (
                  <li key={`${t.title}-${i}`}>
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
                        <span className="block text-[13.5px] leading-snug">{t.title}</span>
                        <span className="text-muted-foreground mt-1 block text-[12px] leading-snug">
                          {t.hook}
                        </span>
                        {t.evidence ? (
                          <span className="text-muted-foreground mt-1 block text-[12px] leading-snug italic">
                            {t.evidence}
                          </span>
                        ) : null}
                        {similar ? (
                          <span className="text-muted-foreground mt-1 block text-[12px] leading-snug">
                            similar to an existing topic — “{similar.title}”
                          </span>
                        ) : null}
                        <span className="mt-2 flex flex-wrap items-center gap-1.5">
                          {channel ? <ChannelDot color={channel.color} size={6} /> : null}
                          <Chip>{t.search_term}</Chip>
                          <Chip>{shortDate(t.suggested_date)}</Chip>
                          <ScoreChip value={t.score} />
                          {t.source_url ? (
                            <a
                              href={t.source_url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-muted-foreground hover:text-foreground transition-editorial text-[11px] tracking-[0.12em] uppercase underline"
                            >
                              source
                            </a>
                          ) : null}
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
            Suggestions come from your channel niche, audience and posted clips.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void generate()}
              disabled={loading}
              className="hair text-foreground transition-editorial hover:bg-raised px-3.5 py-2 text-[13px] disabled:opacity-50"
            >
              {results ? "Regenerate" : "Generate"}
            </button>
            {results ? (
              <button
                type="button"
                onClick={() => void addToBoard()}
                disabled={selected.size === 0 || addTopics.isPending}
                className="bg-lime text-background transition-editorial px-3.5 py-2 text-[13px] font-medium hover:opacity-85 disabled:opacity-40"
              >
                Add {selected.size} to board
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
