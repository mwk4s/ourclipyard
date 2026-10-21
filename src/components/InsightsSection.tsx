import { useState } from "react";
import { ChannelDot, Label, SectionTitle } from "@/components/ui-kit";
import { useAnalyzePerformance, useInsights } from "@/hooks/use-insights";
import { useWorkspace } from "@/hooks/use-workspace";
import { INSIGHT_MIN_CLIPS, INSIGHT_MIN_SAMPLE } from "@/lib/analytics-derive";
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
                  className="text-muted-foreground hover:text-foreground transition-editorial text-[11px] disabled:opacity-50"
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
