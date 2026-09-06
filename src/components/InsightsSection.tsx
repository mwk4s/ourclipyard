import { useState } from "react";
import { ChannelDot, Label, SectionTitle } from "@/components/ui-kit";
import { useAnalyzePerformance, useInsights } from "@/hooks/use-insights";
import { useAdaptTitle } from "@/hooks/use-insights";
import { useAddTopics, useWorkspace } from "@/hooks/use-workspace";
import { INSIGHT_MIN_CLIPS, INSIGHT_MIN_SAMPLE, repurposeCandidate } from "@/lib/analytics-derive";
import type { Channel } from "@/lib/db";

/** "What's working" — measured patterns only, never invented ones. */
export function WhatsWorking({ channels }: { channels: Channel[] }) {
  const { data: workspace } = useWorkspace();
  const { data: insights } = useInsights();
  const analyze = useAnalyzePerformance();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ids = channels.map((c) => c.id);
  const rows = insights.filter(
    (i) => ids.includes(i.channelId) && i.sampleSize >= INSIGHT_MIN_SAMPLE,
  );

  async function run(channelId: string) {
    setPending(channelId);
    setError(null);
    const result = await analyze.mutateAsync({ channelId, force: true });
    if (!result.ok) setError(result.error);
    setPending(null);
  }

  return (
    <section>
      <SectionTitle aside="From real analytics">What&apos;s working</SectionTitle>

      {channels.map((channel) => {
        const posted = workspace.clips.filter((c) => c.channelId === channel.id).length;
        const own = rows.filter((r) => r.channelId === channel.id);
        return (
          <div key={channel.id} className="mb-4">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <ChannelDot color={channel.color} size={6} />
                <Label>{channel.handle}</Label>
              </span>
              {posted >= INSIGHT_MIN_CLIPS ? (
                <button
                  type="button"
                  onClick={() => void run(channel.id)}
                  disabled={pending === channel.id}
                  className="text-muted-foreground hover:text-foreground transition-editorial text-[11px] tracking-[0.12em] uppercase disabled:opacity-50"
                >
                  {pending === channel.id ? "Analysing" : "Analyse"}
                </button>
              ) : null}
            </div>

            {posted < INSIGHT_MIN_CLIPS ? (
              <p className="text-muted-foreground text-[12px]">
                Not enough data yet — needs {INSIGHT_MIN_CLIPS}+ posted clips ({posted} so far)
              </p>
            ) : own.length === 0 ? (
              <p className="text-muted-foreground text-[12px]">
                No patterns measured yet — run an analysis.
              </p>
            ) : (
              <ul>
                {own.map((row) => (
                  <li
                    key={row.id}
                    className="hair-b grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5"
                  >
                    <span className="text-[13px] leading-snug">{row.finding}</span>
                    <span className="text-muted-foreground shrink-0 text-[11px]">
                      {row.sampleSize} clips · {row.confidence}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}

      {error ? <p className="text-danger text-[12px]">{error}</p> : null}
    </section>
  );
}

/** One compact row, and only when an honest repurposing candidate exists. */
export function RepurposeRow({ channels }: { channels: Channel[] }) {
  const { data: workspace } = useWorkspace();
  const adapt = useAdaptTitle();
  const addTopics = useAddTopics();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidate = repurposeCandidate(channels, workspace.clips, workspace.topics);
  if (!candidate) return null;

  async function apply() {
    if (!candidate) return;
    setError(null);
    const result = await adapt.mutateAsync({
      fromChannelId: candidate.fromChannel.id,
      toChannelId: candidate.toChannel.id,
      title: candidate.clip.title,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await addTopics.mutateAsync([
      {
        channelId: candidate.toChannel.id,
        title: result.title,
        searchTerm: candidate.clip.title,
        hook: "",
        why: `Adapted from a top-10% clip on ${candidate.fromChannel.handle}.`,
        score: 70,
        targetDate: null,
        source: "ai" as const,
      },
    ]);
    setDone(true);
  }

  return (
    <div className="hair bg-surface flex flex-wrap items-center justify-between gap-3 p-3">
      <span className="min-w-0 text-[13px] leading-snug">
        This performed well on {candidate.fromChannel.handle} — worth adapting for{" "}
        {candidate.toChannel.handle}?
        <span className="text-muted-foreground mt-1 block text-[12px]">
          {candidate.clip.title}
        </span>
      </span>
      {done ? (
        <span className="text-muted-foreground shrink-0 text-[12px]">
          Added to {candidate.toChannel.handle}
        </span>
      ) : (
        <button
          type="button"
          onClick={() => void apply()}
          disabled={adapt.isPending || addTopics.isPending}
          className="hair text-foreground transition-editorial hover:bg-raised shrink-0 px-3 py-1.5 text-[12.5px] disabled:opacity-50"
        >
          {adapt.isPending ? "Adapting" : `Adapt for ${candidate.toChannel.handle}`}
        </button>
      )}
      {error ? <span className="text-danger w-full text-[12px]">{error}</span> : null}
    </div>
  );
}
