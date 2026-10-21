import { useEffect, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "@tanstack/react-router";
import { ChannelDot, buttonPrimary, buttonSecondary } from "@/components/ui-kit";
import { useSaveYouTubeLink } from "@/hooks/use-youtube";
import type { Channel } from "@/lib/db";
import { compact, full, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const PICK_KEY = "clipyard.dashboard.channel.";

/** The channel shown on a platform dashboard, remembered per platform in this browser. */
export function usePickedChannel(
  platform: "youtube" | "tiktok",
  channels: Channel[],
): [string, (id: string) => void] {
  const [picked, setPicked] = useState("");
  useEffect(() => {
    try {
      setPicked(window.localStorage.getItem(PICK_KEY + platform) ?? "");
    } catch {
      // No storage (private mode): the first channel is used.
    }
  }, [platform]);

  const valid = channels.some((c) => c.id === picked) ? picked : (channels[0]?.id ?? "");
  const choose = (id: string) => {
    setPicked(id);
    try {
      window.localStorage.setItem(PICK_KEY + platform, id);
    } catch {
      // Not remembered; it still switches for this visit.
    }
  };
  return [valid, choose];
}

export function ChannelPicker({
  channels,
  value,
  onChange,
}: {
  channels: Channel[];
  value: string;
  onChange: (id: string) => void;
}) {
  const current = channels.find((c) => c.id === value);
  return (
    <label className="hair bg-raised relative flex items-center gap-2 py-2 pr-8 pl-3 text-[14px]">
      <ChannelDot color={current?.color ?? "#8B93A5"} />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Channel shown on this page"
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {channels.map((c) => (
          <option key={c.id} value={c.id}>
            {c.handle}
          </option>
        ))}
      </select>
      <span className="truncate">{current?.handle ?? "Pick a channel"}</span>
      <span aria-hidden className="text-muted-foreground absolute right-3 text-[11px]">
        ▾
      </span>
    </label>
  );
}

interface Point {
  date: string;
  value: number;
}

function TrendTooltip({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: { payload: Point }[];
  unit: string;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload;
  return (
    <div className="card px-3 py-2">
      <div className="label-xs">{shortDate(p.date)}</div>
      <div className="num mt-1 text-[16px]">
        {full(p.value)} <span className="text-muted-foreground text-[12px] font-normal">{unit}</span>
      </div>
    </div>
  );
}

/** A soft area chart for the last 30 days of one number. */
export function TrendChart({
  values,
  unit,
  color = "#5B8DEF",
  height = 180,
  zeroBased = true,
}: {
  values: number[];
  unit: string;
  color?: string;
  height?: number;
  zeroBased?: boolean;
}) {
  const data: Point[] = values.map((value, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - (values.length - 1 - i));
    return { date: dt.toISOString().slice(0, 10), value };
  });
  const id = `trend-${unit.replace(/\W/g, "")}`;
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            tickFormatter={(v: string) => shortDate(v)}
            tick={{ fill: "#8B93A5", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval={6}
            dy={6}
          />
          <YAxis
            tickFormatter={(v: number) => compact(v)}
            tick={{ fill: "#8B93A5", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={44}
            domain={zeroBased ? [0, "auto"] : ["dataMin", "dataMax"]}
          />
          <Tooltip content={<TrendTooltip unit={unit} />} cursor={{ stroke: "rgba(255,255,255,0.12)" }} />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A dashboard with no channels of its platform yet: one button to add the first. */
export function NoChannelsYet({ platform }: { platform: Channel["platform"] }) {
  const tiktok = platform === "tiktok";
  return (
    <section className="card p-6 sm:p-7">
      <h2 className="display text-[28px] leading-tight">
        {tiktok ? "No TikTok accounts yet" : "No YouTube channels yet"}
      </h2>
      <p className="text-muted-foreground mt-2 max-w-[62ch] text-[14px] leading-relaxed">
        {tiktok
          ? "Add your TikTok account as its own channel. It gets its own page, numbers and ideas, separate from YouTube."
          : "Add your YouTube channel as its own channel. It gets its own page, numbers and ideas, separate from TikTok."}
      </p>
      <Link to="/channels" search={{ add: platform }} className={cn(buttonPrimary, "mt-5")}>
        {tiktok ? "Add a TikTok account" : "Add a YouTube channel"}
      </Link>
    </section>
  );
}

/** Shown when YouTube doesn't know a channel's @handle: paste the real link once. */
export function YouTubeLinkFix({
  channelId,
  onSaved,
  className,
}: {
  channelId: string;
  onSaved: () => void;
  className?: string;
}) {
  const save = useSaveYouTubeLink();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const result = await save.mutateAsync({ channelId, url });
    if (!result.ok) return setError(result.error);
    setUrl("");
    onSaved();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className={cn("flex max-w-[560px] flex-col gap-2 sm:flex-row", className)}>
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="youtube.com/@yourchannel"
        inputMode="url"
        aria-label="The channel's YouTube link"
        className="hair bg-raised placeholder:text-muted-foreground min-w-0 flex-1 rounded-lg px-3 py-2 text-[14px] outline-none focus:border-[var(--lime)]/50"
      />
      <button type="submit" disabled={save.isPending || url.trim().length < 3} className={buttonSecondary}>
        {save.isPending ? "Saving…" : "Save and refresh"}
      </button>
      {error ? <p className="text-danger text-[13px] sm:self-center">{error}</p> : null}
    </form>
  );
}

/** Numbered setup steps inside a card; `collapsible` hides the steps behind "Show me how". */
export function SetupSteps({
  title,
  intro,
  steps,
  collapsible = false,
}: {
  title: string;
  intro: string;
  steps: { text: string; href?: string; linkText?: string; code?: string }[];
  collapsible?: boolean;
}) {
  const list = (
    <ol className="mt-5 flex flex-col gap-3">
      {steps.map((step, i) => (
        <li key={step.text} className="flex gap-3 text-[14px] leading-relaxed">
          <span className="bg-[var(--accent-soft)] text-lime grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold">
            {i + 1}
          </span>
          <span>
            {step.text}{" "}
            {step.href ? (
              <a
                href={step.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-lime underline-offset-2 hover:underline"
              >
                {step.linkText ?? "Open"}
              </a>
            ) : null}
            {step.code ? (
              <code className="bg-raised ml-1 rounded-md px-1.5 py-0.5 text-[12.5px] break-all">{step.code}</code>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );

  if (collapsible) {
    return (
      <details className="card group p-5 sm:p-6">
        <summary className="flex cursor-pointer list-none flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="display block text-[22px] leading-tight">{title}</span>
            <span className="text-muted-foreground mt-1.5 block max-w-[62ch] text-[13.5px] leading-relaxed">
              {intro}
            </span>
          </span>
          <span className="text-lime shrink-0 text-[13px] whitespace-nowrap sm:pt-1">
            <span className="group-open:hidden">Show me how</span>
            <span className="hidden group-open:inline">Hide</span>
          </span>
        </summary>
        {list}
      </details>
    );
  }

  return (
    <section className="card p-6 sm:p-7">
      <h2 className="display text-[28px] leading-tight">{title}</h2>
      <p className="text-muted-foreground mt-2 max-w-[62ch] text-[14px] leading-relaxed">{intro}</p>
      {list}
    </section>
  );
}
