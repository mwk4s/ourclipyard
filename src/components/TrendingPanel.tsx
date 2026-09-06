import { SectionTitle } from "@/components/ui-kit";
import { useRefreshTrending, useTrending } from "@/hooks/use-trending";
import { compact } from "@/lib/format";

function age(iso: string): string {
  const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3600000));
  if (hours < 1) return "now";
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export function TrendingPanel({ channelId }: { channelId: string }) {
  const query = useTrending(channelId);
  const refresh = useRefreshTrending(channelId);
  const result = query.data;
  const busy = query.isLoading || refresh.isPending;

  const videos = result?.ok ? result.videos.slice(0, 8) : [];
  const top = videos[0]?.views ?? 0;
  const fetchedAt = videos[0]?.fetchedAt;
  const error = result && !result.ok ? result.error : null;

  return (
    <section>
      <SectionTitle
        aside={
          <button
            type="button"
            onClick={() => refresh.mutate()}
            disabled={busy || !channelId}
            className="text-muted-foreground hover:text-foreground transition-editorial text-[11px] tracking-[0.14em] uppercase disabled:opacity-50"
          >
            {busy ? "Refreshing" : "Refresh"}
          </button>
        }
      >
        Trending this week
      </SectionTitle>

      <div className="mb-3 flex items-baseline justify-between">
        <span className="label-xs">Top videos in this niche</span>
        <span className="label-xs">
          {fetchedAt ? `Fetched ${age(fetchedAt)} ago` : "Not fetched yet"}
        </span>
      </div>

      {busy ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-surface h-[34px] w-full animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <p className="text-muted-foreground text-[13px]">{error}</p>
      ) : videos.length === 0 ? (
        <p className="text-muted-foreground text-[13px]">
          No trending videos yet — hit Refresh to pull the last seven days.
        </p>
      ) : (
        <ul>
          {videos.map((v) => (
            <li key={v.youtubeVideoId} className="hair-b py-2.5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4">
                <a
                  href={`https://www.youtube.com/watch?v=${v.youtubeVideoId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-editorial truncate text-[13.5px] hover:text-[var(--lime)]"
                >
                  {v.title}
                </a>
                <span className="num shrink-0 text-[13px]">{compact(v.views)}</span>
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span className="text-muted-foreground truncate text-[12px]">{v.channelTitle}</span>
                <span className="label-xs shrink-0">{age(v.publishedAt)}</span>
              </div>
              <div className="mt-2 h-px w-full bg-[var(--border)]">
                <div
                  className="h-px bg-[var(--lime)]"
                  style={{ width: `${top > 0 ? Math.max(2, Math.round((v.views / top) * 100)) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
