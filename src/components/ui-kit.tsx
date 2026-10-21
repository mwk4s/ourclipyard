import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { compact, delta } from "@/lib/format";

export function ChannelDot({ color, size = 7 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-full"
      style={{ background: color, width: size, height: size }}
    />
  );
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("label-xs", className)}>{children}</div>;
}

export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: string;
  meta?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 pb-6 sm:flex sm:justify-between">
      <div className="min-w-0">
        {meta ? <Label className="mb-2">{meta}</Label> : null}
        <h1 className="display truncate text-3xl font-semibold sm:text-4xl">{title}</h1>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="hair-b mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 pb-2">
      <Label>{children}</Label>
      {aside ? <div className="label-xs shrink-0">{aside}</div> : null}
    </div>
  );
}

export function Delta({ value, invert = false }: { value: number; invert?: boolean }) {
  const good = invert ? value < 0 : value > 0;
  return (
    <span className={cn("text-[12px] tabular-nums", good ? "text-lime" : "text-danger")}>
      {delta(value)}
    </span>
  );
}

export function StatTile({
  label,
  value,
  raw,
  deltaValue,
  deltaLabel = "vs prev period",
  note,
  suffix,
  live = false,
}: {
  label: string;
  value: ReactNode;
  raw?: ReactNode;
  /** Percent change; null when there is nothing to compare with. */
  deltaValue: number | null;
  deltaLabel?: string;
  /** Replaces the change line entirely, for tiles with no earlier period. */
  note?: string;
  suffix?: string;
  live?: boolean;
}) {
  return (
    <div className="hair bg-surface hover:bg-raised transition-editorial p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Label>{label}</Label>
        {live ? (
          <span
            aria-label="Live synced from YouTube"
            className="bg-lime inline-block h-1.5 w-1.5 rounded-full"
          />
        ) : null}
      </div>
      <div className="num mt-3 flex items-baseline gap-1 text-[42px] leading-none sm:text-[56px]">
        <span>{value}</span>
        {suffix ? <span className="text-muted-foreground text-2xl">{suffix}</span> : null}
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        {note ? (
          <span className="text-muted-foreground text-[12px]">{note}</span>
        ) : deltaValue === null ? (
          <span className="text-muted-foreground text-[12px]">No earlier data yet</span>
        ) : (
          <>
            <Delta value={deltaValue} />
            <span className="text-muted-foreground text-[12px]">{deltaLabel}</span>
          </>
        )}
      </div>
      {raw ? <div className="text-muted-foreground mt-1 text-[12px] tabular-nums">{raw}</div> : null}
    </div>
  );
}

/** Percent change, or null when there is no earlier value to compare with. */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** A number that eases to its new value when it changes (instant with reduced motion). */
export function AnimatedNumber({
  value,
  format = compact,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    const end = value;
    if (start === end) return;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      from.current = end;
      setShown(end);
      return;
    }
    let frame = 0;
    const begin = performance.now();
    const duration = 500;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - begin) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(start + (end - start) * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else from.current = end;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      from.current = end;
    };
  }, [value]);

  return <span className="tabular-nums">{format(Math.round(shown))}</span>;
}

/** Tiny uppercase platform marker — no extra colour, so lime stays the only accent. */
export function PlatformTag({ platform }: { platform: "yt" | "tt" }) {
  return (
    <span
      title={platform === "yt" ? "YouTube" : "TikTok"}
      className="hair text-muted-foreground inline-flex shrink-0 items-center rounded-[2px] px-1 py-px text-[9.5px] leading-3 font-medium tracking-[0.12em] uppercase"
    >
      {platform === "yt" ? "YT" : "TT"}
    </span>
  );
}

/** Video thumbnail: wide for YouTube, upright for TikTok. Hides itself if the image fails. */
export function Thumb({
  src,
  shape,
  alt,
}: {
  src: string | null;
  shape: "wide" | "tall";
  alt: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn(
        "bg-raised shrink-0 rounded-[2px] object-cover",
        shape === "wide" ? "h-9 w-16" : "h-12 w-[27px]",
      )}
    />
  );
}

/** Shown instead of empty dashboards until the first channel exists. */
export function EmptyWorkspace() {
  const steps = [
    { n: "01", title: "Add a channel", hint: "Handle, niche and weekly target.", to: "/channels", search: { add: "1" } },
    { n: "02", title: "Connect YouTube", hint: "Pulls real views and subscribers.", to: "/channels", search: {} },
    { n: "03", title: "Generate topics", hint: "AI ideas grounded in what's trending.", to: "/topics", search: { generate: "1" } },
  ] as const;
  return (
    <section className="hair bg-surface p-5 sm:p-8">
      <div className="label-xs">Get started</div>
      <h2 className="display mt-2 text-2xl font-semibold sm:text-3xl">Three steps to a live dashboard</h2>
      <ol className="mt-6 grid gap-px bg-[var(--border)] sm:grid-cols-3">
        {steps.map((step) => (
          <li key={step.n} className="bg-surface">
            <Link
              to={step.to}
              search={step.search}
              className="transition-editorial hover:bg-raised block h-full p-4"
            >
              <span className="num text-lime text-[28px] leading-none">{step.n}</span>
              <span className="mt-3 block text-[14px] font-medium">{step.title}</span>
              <span className="text-muted-foreground mt-1 block text-[12.5px]">{step.hint}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "hair text-muted-foreground inline-flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] leading-4",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Score({ value }: { value: number }) {
  const hot = value >= 85;
  return (
    <span
      className={cn(
        "num rounded-[2px] px-1.5 py-0.5 text-[13px] leading-4",
        hot ? "bg-lime text-background" : "hair text-foreground",
      )}
      title="Estimated hook strength"
    >
      {value}
    </span>
  );
}

export function ProgressBar({
  value,
  target,
  color,
}: {
  value: number;
  target: number;
  color: string;
}) {
  const pct = Math.min(100, Math.round((value / target) * 100));
  const behind = value < target;
  return (
    <div className="flex items-center gap-2">
      <div className="bg-raised h-[3px] w-full max-w-[110px] overflow-hidden">
        <div
          className="h-full transition-editorial"
          style={{ width: `${pct}%`, background: behind ? "var(--danger)" : color }}
        />
      </div>
      <span className="text-muted-foreground text-[12px] tabular-nums">
        {value}/{target}
      </span>
    </div>
  );
}

export function Sparkline({
  data,
  color,
  width = 92,
  height = 24,
}: {
  data: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 2) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" opacity="0.85" />
    </svg>
  );
}

export function CompactNumber({ value }: { value: number }) {
  return <span className="tabular-nums">{compact(value)}</span>;
}
