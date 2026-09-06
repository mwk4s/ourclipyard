import type { ReactNode } from "react";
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
  suffix,
  live = false,
}: {
  label: string;
  value: string;
  raw?: string;
  deltaValue: number;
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
        <Delta value={deltaValue} />
        <span className="text-muted-foreground text-[12px]">vs prev period</span>
      </div>
      {raw ? <div className="text-muted-foreground mt-1 text-[12px] tabular-nums">{raw}</div> : null}
    </div>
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
