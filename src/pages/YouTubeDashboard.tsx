import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AnimatedNumber,
  EmptyWorkspace,
  PageHeader,
  SectionTitle,
  StatTile,
  Thumb,
  buttonPrimary,
  percentChange,
} from "@/components/ui-kit";
import { ChannelPicker, SetupSteps, TrendChart, usePickedChannel } from "@/components/DashboardParts";
import { useWorkspace } from "@/hooks/use-workspace";
import { relativeTime, useConnectionFor, useRefreshYouTube } from "@/hooks/use-youtube";
import { useIntegrationStatus } from "@/hooks/use-integrations";
import { viewsAfter } from "@/lib/early-views";
import { compact, full, shortDate } from "@/lib/format";
import { youtubeThumbnail, youtubeWatchUrl } from "@/lib/links";
import { cn } from "@/lib/utils";

type Sort = "newest" | "views";

export function YouTubeDashboard() {
  const { data, isLoading } = useWorkspace();
  const channels = data.channels;
  const [channelId, setChannelId] = usePickedChannel("youtube", channels);
  const channel = channels.find((c) => c.id === channelId);
  const connection = useConnectionFor(channelId);
  const { data: status } = useIntegrationStatus();
  const refresh = useRefreshYouTube();
  const [sort, setSort] = useState<Sort>("newest");

  if (!isLoading && channels.length === 0) {
    return (
      <div>
        <PageHeader title="YouTube" meta="Live numbers for one channel at a time." />
        <EmptyWorkspace />
      </div>
    );
  }

  const signedIn = Boolean(connection?.isConnected);
  const canRefresh = signedIn || Boolean(status?.youtubeApiKey);
  const result = refresh.data;
  const videos = data.clips
    .filter((c) => c.channelId === channelId)
    .sort((a, b) =>
      sort === "views"
        ? b.lifetimeViews - a.lifetimeViews
        : (b.publishedAt ?? b.postedAt).localeCompare(a.publishedAt ?? a.postedAt),
    );
  const lastRefresh = channel?.youtubeRefreshedAt ?? connection?.lastSyncedAt ?? null;
  const hasDaily = (channel?.history ?? []).some((v) => v > 0);

  return (
    <div>
      <PageHeader
        title="YouTube"
        meta={
          lastRefresh
            ? `${relativeTime(lastRefresh).replace(/^synced/, "Refreshed")} · ${signedIn ? "full analytics" : "public numbers"}`
            : "Pick a channel and press Refresh to pull its numbers."
        }
        actions={
          <>
            <ChannelPicker channels={channels} value={channelId} onChange={setChannelId} />
            <button
              type="button"
              onClick={() => channelId && refresh.mutate(channelId)}
              disabled={!channelId || refresh.isPending || !canRefresh}
              className={buttonPrimary}
            >
              {refresh.isPending ? "Refreshing…" : "Refresh"}
            </button>
          </>
        }
      />

      {result && !result.ok ? (
        <p className="text-danger -mt-6 mb-8 text-[13.5px]">{result.error}</p>
      ) : result?.ok ? (
        <p className="text-muted-foreground -mt-6 mb-8 text-[13.5px]">
          Updated — {result.videos} recent videos read{result.mode === "public" ? " from public data" : ""}.
        </p>
      ) : null}

      {status && !canRefresh ? (
        <div className="mb-10">
          <SetupSteps
            title="Turn on Refresh"
            intro="Refresh reads your channel's public numbers with a free YouTube API key — about 5 minutes, once. After that it's one click here, and the numbers also update by themselves every night."
            steps={[
              {
                text: "Open Google Cloud's API library and enable “YouTube Data API v3”.",
                href: "https://console.cloud.google.com/apis/library/youtube.googleapis.com",
                linkText: "Open",
              },
              {
                text: "Go to Credentials → Create credentials → API key, and copy the key.",
                href: "https://console.cloud.google.com/apis/credentials",
                linkText: "Open",
              },
              { text: "In Vercel → your project → Settings → Environment Variables, add", code: "YOUTUBE_API_KEY" },
              { text: "Redeploy (Deployments → ⋯ → Redeploy), then press Refresh here." },
            ]}
          />
        </div>
      ) : null}

      {channel ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Subscribers"
              value={<AnimatedNumber value={channel.subscribers} />}
              raw={channel.subscribers >= 1000 ? full(channel.subscribers) : undefined}
              deltaValue={percentChange(channel.subscribers, channel.subscribersPrev)}
              deltaLabel="vs 30 days ago"
            />
            <StatTile
              label="Views, last 30 days"
              value={<AnimatedNumber value={channel.views30d} />}
              deltaValue={percentChange(channel.views30d, channel.views30dPrev)}
              deltaLabel="vs previous 30"
            />
            <StatTile
              label="Total views"
              value={<AnimatedNumber value={channel.totalViews} />}
              raw={channel.totalViews >= 1000 ? full(channel.totalViews) : undefined}
              deltaValue={null}
              note="All time"
            />
            <StatTile
              label="Videos"
              value={<AnimatedNumber value={channel.videoCount} format={String} />}
              deltaValue={null}
              note={`${channel.postedThisWeek} posted this week`}
            />
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            <section className="card p-5 sm:p-6">
              <SectionTitle aside="Last 30 days">Views per day</SectionTitle>
              <TrendChart values={channel.history} unit="views" />
              {!hasDaily && !signedIn ? (
                <p className="text-muted-foreground mt-3 text-[12.5px]">
                  Daily views appear from the second day of refreshing (they're the change in total
                  views since the day before).
                </p>
              ) : null}
            </section>
            <section className="card p-5 sm:p-6">
              <SectionTitle aside="Last 30 days">Subscribers</SectionTitle>
              <TrendChart values={channel.subsHistory} unit="subscribers" zeroBased={false} />
            </section>
          </div>

          <section className="mt-12">
            <SectionTitle
              aside={
                <span className="hair inline-flex overflow-hidden">
                  {(["newest", "views"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSort(s)}
                      className={cn(
                        "transition-editorial px-3 py-1 text-[12.5px]",
                        sort === s ? "bg-[var(--accent-soft)] text-lime" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {s === "newest" ? "Newest" : "Most viewed"}
                    </button>
                  ))}
                </span>
              }
            >
              Videos
            </SectionTitle>
            {videos.length === 0 ? (
              <p className="text-muted-foreground text-[14px]">
                No videos yet — press Refresh to read the channel's latest uploads.
              </p>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="hair-b">
                      {["Video", "Published", "Views", "First day", "Likes", "Comments", "Engagement"].map((h) => (
                        <th key={h} className="label-xs px-4 py-3 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {videos.map((v) => {
                      const dayOne = viewsAfter(v.publishedAt, v.snapshots, 24);
                      const engagement =
                        v.lifetimeViews > 0 ? ((v.likes + v.comments) / v.lifetimeViews) * 100 : null;
                      return (
                        <tr key={v.id} className="hair-b transition-editorial last:border-0 hover:bg-white/[0.02]">
                          <td className="max-w-[360px] px-4 py-3">
                            <div className="flex items-center gap-3">
                              <Thumb
                                src={v.youtubeVideoId ? youtubeThumbnail(v.youtubeVideoId) : null}
                                shape="wide"
                                alt=""
                              />
                              {v.youtubeVideoId ? (
                                <a
                                  href={youtubeWatchUrl(v.youtubeVideoId)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:text-lime transition-editorial truncate text-[13.5px]"
                                >
                                  {v.title}
                                </a>
                              ) : (
                                <span className="truncate text-[13.5px]">{v.title}</span>
                              )}
                            </div>
                          </td>
                          <td className="text-muted-foreground px-4 py-3 text-[13px] whitespace-nowrap">
                            {shortDate((v.publishedAt ?? v.postedAt).slice(0, 10))}
                          </td>
                          <td className="num px-4 py-3 text-[14px]">{compact(v.lifetimeViews)}</td>
                          <td className="num text-muted-foreground px-4 py-3 text-[14px]">
                            {dayOne === null ? "—" : `≈${compact(dayOne)}`}
                          </td>
                          <td className="num px-4 py-3 text-[14px]">{compact(v.likes)}</td>
                          <td className="num px-4 py-3 text-[14px]">{compact(v.comments)}</td>
                          <td className="num px-4 py-3 text-[14px]">
                            {engagement === null ? "—" : `${engagement.toFixed(1)}%`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-muted-foreground mt-8 text-[13px] leading-relaxed">
            {signedIn
              ? "This channel is signed in with Google, so Refresh also reads watch time and retention."
              : "Want watch time and retention too? Sign the channel in with Google under "}
            {signedIn ? null : (
              <Link to="/channels" search={{ open: channel.id }} className="text-lime hover:underline">
                Channels → Connect
              </Link>
            )}
            {signedIn ? null : "."}
          </p>
        </>
      ) : null}
    </div>
  );
}
