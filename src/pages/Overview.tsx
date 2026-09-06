import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { useScope } from "@/components/channel-scope";
import {
  ChannelDot,
  Delta,
  Label,
  PageHeader,
  ProgressBar,
  SectionTitle,
  Score,
  StatTile,
} from "@/components/ui-kit";
import { useWorkspace } from "@/hooks/use-workspace";
import { TrendingPanel } from "@/components/TrendingPanel";
import { useYoutubeConnections } from "@/hooks/use-youtube";
import { compact, full, shortDate } from "@/lib/format";
import { RepurposeRow, WhatsWorking } from "@/components/InsightsSection";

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
  const { activeChannels, scope } = useScope();
  const { data: workspace } = useWorkspace();
  const { data: connections } = useYoutubeConnections();
  const topics = workspace.topics;

  const days = activeChannels[0]?.history.length ?? 30;
  const data = Array.from({ length: days }, (_, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - (days - 1 - i));
    return {
      day: i + 1,
      date: dt.toISOString().slice(0, 10),
      views: activeChannels.reduce((sum, c) => sum + (c.history[i] ?? 0), 0),
    };
  });
  const subs = activeChannels.reduce((s, c) => s + c.subscribers, 0);
  const views30d = activeChannels.reduce((s, c) => s + c.views30d, 0);
  const clips7d = activeChannels.reduce((s, c) => s + c.postedThisWeek, 0);
  const ids = activeChannels.map((c) => c.id);
  const queue = topics.filter((t) => t.column !== "posted" && ids.includes(t.channelId));

  const connectedIds = new Set(
    (connections ?? []).filter((c) => c.isConnected).map((c) => c.channelId),
  );
  const anyLive = activeChannels.some((c) => connectedIds.has(c.id));

  const behind = activeChannels.filter((c) => c.postedThisWeek < c.weeklyTarget);
  const fresh = [...queue].sort((a, b) => b.hookScore - a.hookScore).slice(0, 5);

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
            Updated 4 min ago
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-px bg-[var(--border)] lg:grid-cols-4">
        <StatTile
          label="Total subscribers"
          value={compact(subs)}
          raw={full(subs)}
          deltaValue={4.8}
          live={anyLive}
        />
        <StatTile
          label="Views (30d)"
          value={compact(views30d)}
          raw={full(views30d)}
          deltaValue={12.4}
          live={anyLive}
        />
        <StatTile label="Clips posted (7d)" value={String(clips7d)} deltaValue={-8.2} live={anyLive} />
        <StatTile label="Topics in queue" value={String(queue.length)} deltaValue={21} />
      </div>

      <section className="mt-12">
        <SectionTitle aside="Daily views">Combined performance</SectionTitle>
        <div className="hair bg-surface p-4 pt-6 sm:p-6">
          <div className="mb-6 flex flex-wrap items-end gap-x-10 gap-y-4">
            <div>
              <Label>30-day total</Label>
              <div className="num mt-2 text-[44px] leading-none sm:text-[64px]">
                {compact(data.reduce((s, p) => s + p.views, 0))}
              </div>
            </div>
            <div>
              <Label>Daily average</Label>
              <div className="num mt-2 text-[24px] leading-none">
                {compact(Math.round(data.reduce((s, p) => s + p.views, 0) / 30))}
              </div>
            </div>
            <div>
              <Label>Peak day</Label>
              <div className="num mt-2 flex items-baseline gap-2 text-[24px] leading-none">
                {compact(Math.max(...data.map((p) => p.views)))}
                <Delta value={12.4} />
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
                  tick={{ fill: "#8A8780", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={6}
                  dy={8}
                />
                <YAxis
                  tickFormatter={(v: number) => compact(v)}
                  tick={{ fill: "#8A8780", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: "rgba(255,255,255,0.14)" }} />
                <Line
                  type="linear"
                  dataKey="views"
                  stroke="#D6FF3F"
                  strokeWidth={1.5}
                  dot={false}
                  activeDot={{ r: 2.5, fill: "#D6FF3F", strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <div className="mt-12">
        <RepurposeRow channels={activeChannels} />
      </div>

      <div className="mt-12">
        <WhatsWorking channels={activeChannels} />
      </div>

      <div className="mt-12">
        <TrendingPanel channelId={activeChannels[0]?.id ?? ""} />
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
                      <ChannelDot color={ch?.color ?? "#8A8780"} size={6} />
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
