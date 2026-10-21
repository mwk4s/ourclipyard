import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Label, PlatformTag, SectionTitle } from "@/components/ui-kit";
import type { Channel } from "@/lib/db";
import { compact, full, shortDate } from "@/lib/format";

interface AudiencePoint {
  date: string;
  total: number;
  youtube: number;
  tiktok: number;
}

function AudienceTooltip({ active, payload }: { active?: boolean; payload?: { payload: AudiencePoint }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload;
  return (
    <div className="hair bg-raised px-2.5 py-2">
      <div className="label-xs">{shortDate(p.date)}</div>
      <div className="num mt-1 text-[18px]">{full(p.total)}</div>
      <div className="text-muted-foreground mt-1 text-[11.5px] tabular-nums">
        YT {compact(p.youtube)} · TT {compact(p.tiktok)}
      </div>
    </div>
  );
}

/** Combined audience over 30 days: lime for the total, off-white per platform. */
export function AudienceSection({ channels }: { channels: Channel[] }) {
  const hasTikTok = channels.some((c) => c.tiktok);
  const data: AudiencePoint[] = Array.from({ length: 30 }, (_, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - (29 - i));
    const youtube = channels.reduce((s, c) => s + (c.subsHistory[i] ?? 0), 0);
    const tiktok = channels.reduce((s, c) => s + (c.tiktok?.followersHistory[i] ?? 0), 0);
    return { date: dt.toISOString().slice(0, 10), youtube, tiktok, total: youtube + tiktok };
  });
  const latest = data[data.length - 1] ?? { total: 0, youtube: 0, tiktok: 0, date: "" };

  return (
    <section>
      <SectionTitle aside="YouTube subscribers + TikTok followers">Audience</SectionTitle>
      <div className="hair bg-surface p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-end gap-x-10 gap-y-3">
          <div>
            <Label>Total audience</Label>
            <div className="num mt-2 text-[40px] leading-none sm:text-[52px]">{compact(latest.total)}</div>
          </div>
          <div className="flex items-center gap-2">
            <PlatformTag platform="yt" />
            <span className="num text-[20px]">{compact(latest.youtube)}</span>
          </div>
          <div className="flex items-center gap-2">
            <PlatformTag platform="tt" />
            <span className="num text-[20px]">{hasTikTok ? compact(latest.tiktok) : "—"}</span>
          </div>
        </div>
        <div className="h-[160px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
              <XAxis dataKey="date" hide />
              <YAxis
                tickFormatter={(v: number) => compact(v)}
                tick={{ fill: "#8A8780", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={44}
                domain={["dataMin", "dataMax"]}
              />
              <Tooltip content={<AudienceTooltip />} cursor={{ stroke: "rgba(255,255,255,0.14)" }} />
              <Line type="linear" dataKey="youtube" stroke="#EDEAE4" strokeOpacity={0.45} strokeWidth={1} dot={false} />
              {hasTikTok ? (
                <Line
                  type="linear"
                  dataKey="tiktok"
                  stroke="#EDEAE4"
                  strokeOpacity={0.45}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  dot={false}
                />
              ) : null}
              <Line type="linear" dataKey="total" stroke="#D6FF3F" strokeWidth={1.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-muted-foreground mt-3 text-[11.5px]">
          Solid off-white: YouTube · dashed: TikTok · lime: total
          {hasTikTok ? "" : " — add a TikTok account under Channels to include it"}
        </p>
      </div>
    </section>
  );
}
