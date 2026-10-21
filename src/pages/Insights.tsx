import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useScope } from "@/components/channel-scope";
import {
  ChannelDot,
  EmptyWorkspace,
  PageHeader,
  PlatformTag,
  SectionTitle,
  Thumb,
} from "@/components/ui-kit";
import { useWorkspace } from "@/hooks/use-workspace";
import type { Channel } from "@/lib/db";
import { median, multipleOf, viewsAfter } from "@/lib/early-views";
import { compact, shortDate } from "@/lib/format";
import { youtubeThumbnail, youtubeWatchUrl } from "@/lib/links";
import { cn } from "@/lib/utils";

const textBtn =
  "text-muted-foreground hover:text-foreground transition-editorial text-[12px] disabled:opacity-50";

interface Entry {
  key: string;
  platform: "yt" | "tt";
  channel: Channel;
  title: string;
  url: string | null;
  thumbnail: string | null;
  publishedAt: string | null;
  dayOne: number | null;
  total: number;
  likes: number;
}

function useEntries(channels: Channel[]): Entry[] {
  const { data } = useWorkspace();
  const byId = new Map(channels.map((c) => [c.id, c]));
  const entries: Entry[] = [];
  for (const clip of data.clips) {
    const channel = byId.get(clip.channelId);
    if (!channel) continue;
    entries.push({
      key: `yt:${clip.id}`,
      platform: "yt",
      channel,
      title: clip.title,
      url: clip.youtubeVideoId ? youtubeWatchUrl(clip.youtubeVideoId) : null,
      thumbnail: clip.youtubeVideoId ? youtubeThumbnail(clip.youtubeVideoId) : null,
      publishedAt: clip.publishedAt ?? clip.postedAt,
      dayOne: viewsAfter(clip.publishedAt, clip.snapshots, 24),
      total: clip.lifetimeViews,
      likes: clip.likes,
    });
  }
  for (const post of data.tiktokPosts) {
    const channel = byId.get(post.channelId);
    if (!channel) continue;
    entries.push({
      key: `tt:${post.id}`,
      platform: "tt",
      channel,
      title: post.title || "Untitled post",
      url: post.url,
      thumbnail: post.thumbnailUrl,
      publishedAt: post.postedAt,
      dayOne: viewsAfter(post.postedAt, post.history, 24),
      total: post.views,
      likes: post.likes,
    });
  }
  return entries;
}

function Leaderboard({ channels }: { channels: Channel[] }) {
  const entries = useEntries(channels);
  const [mode, setMode] = useState<"day" | "total">("day");

  // "× usual" compares against the same channel + platform's median.
  const baselines = new Map<string, number>();
  for (const e of entries) {
    const key = `${e.channel.id}:${e.platform}`;
    if (baselines.has(key)) continue;
    const peers = entries.filter((x) => x.channel.id === e.channel.id && x.platform === e.platform);
    const values = peers.map((x) => (mode === "day" ? x.dayOne : x.total)).filter((v): v is number => v !== null);
    baselines.set(key, values.length >= 3 ? median(values) : 0);
  }

  const ranked = entries
    .filter((e) => (mode === "day" ? e.dayOne !== null : e.total > 0))
    .sort((a, b) => (mode === "day" ? (b.dayOne ?? 0) - (a.dayOne ?? 0) : b.total - a.total))
    .slice(0, 15);
  const withoutDayOne = entries.length > 0 && entries.every((e) => e.dayOne === null);

  return (
    <section>
      <SectionTitle
        aside={
          <span className="hair inline-flex">
            {(["day", "total"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "transition-editorial px-2.5 py-1 text-[11px]",
                  mode === m ? "bg-lime text-white rounded-lg" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m === "day" ? "First day" : "All time"}
              </button>
            ))}
          </span>
        }
      >
        Clip leaderboard
      </SectionTitle>

      {mode === "day" && withoutDayOne ? (
        <p className="text-muted-foreground text-[13px]">
          First-day views need a daily snapshot from the day after a clip goes live — they fill in
          automatically for clips posted from now on. Switch to “All time” meanwhile.
        </p>
      ) : ranked.length === 0 ? (
        <p className="text-muted-foreground text-[13px]">
          No clips yet. Connect YouTube or track TikTok posts under Channels.
        </p>
      ) : (
        <ol>
          {ranked.map((e, i) => {
            const value = mode === "day" ? (e.dayOne ?? 0) : e.total;
            const times = multipleOf(value, baselines.get(`${e.channel.id}:${e.platform}`) ?? 0);
            return (
              <li
                key={e.key}
                className="hair-b grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 py-2.5"
              >
                <span className="num text-muted-foreground text-[15px]">{i + 1}</span>
                <div className="flex min-w-0 items-center gap-3">
                  <Thumb src={e.thumbnail} shape={e.platform === "yt" ? "wide" : "tall"} alt="" />
                  <div className="min-w-0">
                    {e.url ? (
                      <a
                        href={e.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-lime transition-editorial block truncate text-[13px]"
                      >
                        {e.title}
                      </a>
                    ) : (
                      <span className="block truncate text-[13px]">{e.title}</span>
                    )}
                    <span className="text-muted-foreground mt-1 flex items-center gap-2 text-[11.5px]">
                      <PlatformTag platform={e.platform} />
                      <ChannelDot color={e.channel.color} size={5} />
                      {e.channel.handle}
                      {e.publishedAt ? ` · ${shortDate(e.publishedAt.slice(0, 10))}` : ""}
                    </span>
                  </div>
                </div>
                <span className="text-right">
                  <span className="num block text-[17px]">
                    {mode === "day" ? "≈" : ""}
                    {compact(value)}
                  </span>
                  {times !== null ? (
                    <span className={cn("text-[11.5px] tabular-nums", times >= 2 ? "text-lime" : "text-muted-foreground")}>
                      {times}× usual
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function perThousand(likes: number, views: number): string {
  return views > 0 ? ((likes / views) * 1000).toFixed(0) : "—";
}

function CrossPlatform({ channels }: { channels: Channel[] }) {
  const { data } = useWorkspace();
  const ids = new Set(channels.map((c) => c.id));
  const pairs = data.tiktokPosts
    .filter((p) => p.clipId && ids.has(p.channelId))
    .map((post) => ({ post, clip: data.clips.find((c) => c.id === post.clipId) }))
    .filter((pair): pair is { post: (typeof data.tiktokPosts)[number]; clip: (typeof data.clips)[number] } =>
      Boolean(pair.clip),
    );

  return (
    <section>
      <SectionTitle aside="Link a TikTok post to its YouTube clip under Channels">
        Same clip, both platforms
      </SectionTitle>
      {pairs.length === 0 ? (
        <p className="text-muted-foreground text-[13px]">
          No linked clips yet. In a channel&apos;s TikTok section, pick “Same clip on YouTube” for a
          post to compare them here.
        </p>
      ) : (
        <div className="hair overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="hair-b bg-surface">
                {["Clip", "", "First day", "7 days", "All time", "Likes / 1K"].map((h, i) => (
                  <th key={`${h}${i}`} className="label-xs px-3 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pairs.map(({ post, clip }) => {
                const rows = [
                  {
                    platform: "yt" as const,
                    day: viewsAfter(clip.publishedAt, clip.snapshots, 24),
                    week: viewsAfter(clip.publishedAt, clip.snapshots, 168),
                    total: clip.lifetimeViews,
                    likes: clip.likes,
                  },
                  {
                    platform: "tt" as const,
                    day: viewsAfter(post.postedAt, post.history, 24),
                    week: viewsAfter(post.postedAt, post.history, 168),
                    total: post.views,
                    likes: post.likes,
                  },
                ];
                const winner = rows[0]!.total >= rows[1]!.total ? "yt" : "tt";
                return rows.map((row, i) => (
                  <tr key={`${post.id}:${row.platform}`} className={cn(i === 1 && "hair-b")}>
                    <td className="max-w-[260px] px-3 py-2 text-[13px]">
                      {i === 0 ? <span className="block truncate">{clip.title}</span> : null}
                    </td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2">
                        <PlatformTag platform={row.platform} />
                        {winner === row.platform ? <span className="text-lime text-[11px]">ahead</span> : null}
                      </span>
                    </td>
                    <td className="num px-3 py-2 text-[14px]">{row.day === null ? "—" : `≈${compact(row.day)}`}</td>
                    <td className="num px-3 py-2 text-[14px]">{row.week === null ? "—" : `≈${compact(row.week)}`}</td>
                    <td className="num px-3 py-2 text-[14px]">{compact(row.total)}</td>
                    <td className="num px-3 py-2 text-[14px]">{perThousand(row.likes, row.total)}</td>
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function HookLibrary({ channels }: { channels: Channel[] }) {
  const { data } = useWorkspace();
  const ids = new Set(channels.map((c) => c.id));
  const hooks = data.topics
    .filter((t) => t.column === "posted" && t.hook.trim() && ids.has(t.channelId))
    .map((topic) => {
      const yt = data.clips.filter((c) => c.topicId === topic.id).reduce((s, c) => s + c.lifetimeViews, 0);
      const tt = data.tiktokPosts.filter((p) => p.topicId === topic.id).reduce((s, p) => s + p.views, 0);
      return { topic, reach: yt + tt, measured: yt + tt > 0 };
    })
    .sort((a, b) => b.reach - a.reach);

  return (
    <section>
      <SectionTitle aside="Your 5 best hooks also guide the AI generator">Hook library</SectionTitle>
      {hooks.length === 0 ? (
        <p className="text-muted-foreground text-[13px]">
          Hooks appear here once topics with a hook are marked as posted. Add the video link when
          you do, so each hook gets its real views.
        </p>
      ) : (
        <ul>
          {hooks.slice(0, 20).map(({ topic, reach, measured }) => {
            const channel = channels.find((c) => c.id === topic.channelId);
            return (
              <li
                key={topic.id}
                className="hair-b grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] leading-snug">“{topic.hook}”</p>
                  <p className="text-muted-foreground mt-1 flex items-center gap-2 truncate text-[11.5px]">
                    <ChannelDot color={channel?.color ?? "#8B93A5"} size={5} />
                    {topic.title}
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="num text-[15px]">{measured ? compact(reach) : "—"}</span>
                  <Link
                    to="/idea"
                    search={{ hook: topic.hook, channel: topic.channelId }}
                    className={textBtn}
                  >
                    Use hook
                  </Link>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function InsightsPage() {
  const { activeChannels, channels, loading, scope } = useScope();

  if (!loading && channels.length === 0) {
    return (
      <div>
        <PageHeader title="Insights" meta="No channels yet" />
        <EmptyWorkspace />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Insights"
        meta={scope === "all" ? "All channels" : (activeChannels[0]?.handle ?? "")}
      />
      <div className="grid gap-14">
        <Leaderboard channels={activeChannels} />
        <CrossPlatform channels={activeChannels} />
        <HookLibrary channels={activeChannels} />
      </div>
    </div>
  );
}
