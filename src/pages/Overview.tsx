import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { useScope } from "@/components/channel-scope";
import {
  AnimatedNumber,
  ChannelDot,
  EmptyWorkspace,
  Label,
  PageHeader,
  ProgressBar,
  SectionTitle,
  Score,
  StatTile,
  percentChange,
} from "@/components/ui-kit";
import { useWorkspace } from "@/hooks/use-workspace";
import { relativeTime, useYoutubeConnections } from "@/hooks/use-youtube";
import { compact, full, shortDate } from "@/lib/format";
import { WhatsWorking } from "@/components/InsightsSection";
import { TodayPanel } from "@/components/TodayPanel";
import { AudienceSection } from "@/components/AudienceSection";
import { weekStart } from "@/lib/db";

interface Point {
  day: number;
  date: string;
  views: number;
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: Point }[];
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload;
  return (
    <div className="hair bg-raised px-2.5 py-2">
      <div className="label-xs">{shortDate(p.date)}</div>
      <div className="num mt-1 text-[18px]">{full(p.views)}</div>
    </div>
  );
}

export function OverviewPage() {
  const { activeChannels, scope, channels, loading } = useScope();
  const { data: workspace } = useWorkspace();
  const { data: connections } = useYoutubeConnections();
  const topics = workspace.topics;

  if (!loading && channels.length === 0) {
    return (
      <div>
        <PageHeader title="Overview" meta="New workspace" />
        <EmptyWorkspace />
      </div>
    );
  }

  // Each channel is one platform: YouTube channels bring subscribers and daily views,
  // TikTok accounts bring followers and per-post views.
  const ytChannels = activeChannels.filter((c) => c.platform === "youtube");
  const ttChannels = activeChannels.filter((c) => c.platform === "tiktok");
  const tiktokOnly = ytChannels.length === 0 && ttChannels.length > 0;
  const days = ytChannels[0]?.history.length ?? 30;
  const data = Array.from({ length: days }, (_, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - (days - 1 - i));
    return {
      day: i + 1,
      date: dt.toISOString().slice(0, 10),
      views: ytChannels.reduce((sum, c) => sum + (c.history[i] ?? 0), 0),
    };
  });
  const ytSubs = ytChannels.reduce((s, c) => s + c.audienceCount, 0);
  const ttFollowers = ttChannels.reduce((s, c) => s + c.audienceCount, 0);
  const audience = ytSubs + ttFollowers;
  const audiencePrev = activeChannels.reduce((s, c) => s + c.audienceCountPrev, 0);
  const views30d = ytChannels.reduce((s, c) => s + c.views30d, 0);
  const views30dPrev = ytChannels.reduce((s, c) => s + c.views30dPrev, 0);
  const ttIds = new Set(ttChannels.map((c) => c.id));
  const ttPostViews = workspace.tiktokPosts
    .filter((p) => ttIds.has(p.channelId))
    .reduce((s, p) => s + p.views, 0);
  const clips7d = activeChannels.reduce((s, c) => s + c.postedThisWeek, 0);
  const clipsLastWeek = activeChannels.reduce((s, c) => s + c.postedLastWeek, 0);
  const ids = activeChannels.map((c) => c.id);
  const queue = topics.filter((t) => t.column !== "posted" && ids.includes(t.channelId));
  const weekEnd = weekStart(1);
  const dueThisWeek = queue.filter((t) => t.targetDate >= weekStart(0) && t.targetDate < weekEnd).length;

  const live = (connections ?? []).filter((c) => c.isConnected && ids.includes(c.channelId));
  const anyLive = live.length > 0;
  const lastSync = live
    .map((c) => c.lastSyncedAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .pop();

  const behind = activeChannels.filter((c) => c.postedThisWeek < c.weeklyTarget);
  const fresh = [...queue].sort((a, b) => b.hookScore - a.hookScore).slice(0, 5);
  const total30 = data.reduce((s, p) => s + p.views, 0);

  return (
    <div>
      <PageHeader
        title="Overview"
        meta={
          scope === "all"
            ? `All channels · last 30 days`
            : `${activeChannels[0]?.handle ?? ""} · last 30 days`
        }
        actions={
          <div className="hair text-muted-foreground hidden px-3 py-1.5 text-[12px] sm:block">
            {lastSync ? relativeTime(lastSync).replace(/^synced/, "Updated") : "Not synced yet"}
          </div>
        }
      />

      <div className="mb-12">
        <TodayPanel channels={activeChannels} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Total audience"
          value={<AnimatedNumber value={audience} />}
          raw={`YouTube ${ytChannels.length > 0 ? compact(ytSubs) : "—"} · TikTok ${ttChannels.length > 0 ? compact(ttFollowers) : "—"}`}
          deltaValue={percentChange(audience, audiencePrev)}
          deltaLabel="vs 30 days ago"
          live={anyLive}
        />
        {tiktokOnly ? (
          <StatTile
            label="Views on TikTok posts"
            value={<AnimatedNumber value={ttPostViews} />}
            raw={full(ttPostViews)}
            deltaValue={null}
            note="All tracked posts"
          />
        ) : (
          <StatTile
            label={ttChannels.length > 0 ? "YouTube views (30d)" : "Views (30d)"}
            value={<AnimatedNumber value={views30d} />}
            raw={full(views30d)}
            deltaValue={percentChange(views30d, views30dPrev)}
            deltaLabel="vs previous 30d"
            live={anyLive}
          />
        )}
        <StatTile
          label="Clips posted (7d)"
          value={<AnimatedNumber value={clips7d} format={String} />}
          deltaValue={percentChange(clips7d, clipsLastWeek)}
          deltaLabel="vs last week"
          live={anyLive}
        />
        <StatTile
          label="Topics in queue"
          value={<AnimatedNumber value={queue.length} format={String} />}
          deltaValue={null}
          note={`${dueThisWeek} scheduled this week`}
        />
      </div>

      {tiktokOnly ? null : (
      <section className="mt-12">
        <SectionTitle aside="Daily views">
          {ttChannels.length > 0 ? "YouTube performance" : "Performance"}
        </SectionTitle>
        <div className="card p-4 pt-6 sm:p-6">
          <div className="mb-6 flex flex-wrap items-end gap-x-10 gap-y-4">
            <div>
              <Label>30-day total</Label>
              <div className="num mt-2 text-[44px] leading-none sm:text-[64px]">
                <AnimatedNumber value={total30} />
              </div>
            </div>
            <div>
              <Label>Daily average</Label>
              <div className="num mt-2 text-[24px] leading-none">
                {compact(Math.round(total30 / 30))}
              </div>
            </div>
            <div>
              <Label>Peak day</Label>
              <div className="num mt-2 text-[24px] leading-none">
                {compact(Math.max(0, ...data.map((p) => p.views)))}
              </div>
            </div>
          </div>

          <div className="h-[220px] w-full sm:h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="0"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => shortDate(v)}
                  tick={{ fill: "#8B93A5", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={6}
                  dy={8}
                />
                <YAxis
                  tickFormatter={(v: number) => compact(v)}
                  tick={{ fill: "#8B93A5", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: "rgba(255,255,255,0.14)" }} />
                <Line
                  type="linear"
                  dataKey="views"
                  stroke="#5B8DEF"
                  strokeWidth={1.5}
                  dot={false}
                  activeDot={{ r: 2.5, fill: "#5B8DEF", strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
      )}

      <div className="mt-12">
        <AudienceSection channels={activeChannels} />
      </div>

      <div className="mt-12">
        <WhatsWorking channels={activeChannels} />
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-12">
        <section>
          <SectionTitle aside={`${behind.length} channel${behind.length === 1 ? "" : "s"}`}>
            Needs attention
          </SectionTitle>
          {behind.length === 0 ? (
            <p className="text-muted-foreground text-[13px]">
              Every channel is at or above its weekly target.
            </p>
          ) : (
            <ul>
              {behind.map((c) => (
                <li
                  key={c.id}
                  className="hair-b transition-editorial grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3 hover:bg-[var(--surface)]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ChannelDot color={c.color} />
                    <span className="truncate text-[13.5px]">{c.handle}</span>
                    <span className="text-muted-foreground hidden truncate text-[12px] sm:inline">
                      {c.niche}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="text-danger text-[12px]">
                      {c.weeklyTarget - c.postedThisWeek} behind
                    </span>
                    <ProgressBar
                      value={c.postedThisWeek}
                      target={c.weeklyTarget}
                      color={c.color}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionTitle aside="Hook score">Fresh topics</SectionTitle>
          <ul>
            {fresh.map((t) => {
              const ch = activeChannels.find((c) => c.id === t.channelId);
              return (
                <li
                  key={t.id}
                  className="hair-b transition-editorial grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3 hover:bg-[var(--surface)]"
                >
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-2">
                      <ChannelDot color={ch?.color ?? "#8B93A5"} size={6} />
                      <span className="label-xs">{ch?.handle}</span>
                    </div>
                    <div className="truncate text-[13.5px]">{t.title}</div>
                  </div>
                  <Score value={t.hookScore} />
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
