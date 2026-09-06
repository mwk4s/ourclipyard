import { useMemo, useState } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { ChannelDot, Label, PageHeader } from "@/components/ui-kit";
import { useScope } from "@/components/channel-scope";
import { monthLabel, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PlanWeekDialog } from "@/components/PlanWeekDialog";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function CalendarPage() {
  const { inScope, channelById, channels } = useScope();
  const { data: workspace } = useWorkspace();
  const schedule = workspace.schedule;
  const [view, setView] = useState<"month" | "week">("month");
  const [planOpen, setPlanOpen] = useState(false);
  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });

  const events = useMemo(() => schedule.filter((s) => inScope(s.channelId)), [schedule, inScope]);
  const byDate = useMemo(() => {
    const map = new Map<string, typeof events>();
    for (const e of events) {
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    }
    return map;
  }, [events]);

  const first = new Date(cursor.year, cursor.month, 1);
  const offset = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();

  const monthCells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (monthCells.length % 7 !== 0) monthCells.push(null);

  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const weekStart = monday.getDate();
  const weekCells = Array.from({ length: 7 }, (_, i) => weekStart + i);

  function shift(dir: number) {
    setCursor((c) => {
      const m = c.month + dir;
      if (m < 0) return { year: c.year - 1, month: 11 };
      if (m > 11) return { year: c.year + 1, month: 0 };
      return { year: c.year, month: m };
    });
  }

  const cells = view === "month" ? monthCells : weekCells;

  return (
    <div>
      <PageHeader
        title="Calendar"
        meta={`${events.length} scheduled posts`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlanOpen(true)}
              className="bg-lime text-background transition-editorial px-3.5 py-2 text-[13px] font-medium tracking-tight hover:opacity-85"
            >
              Plan the week
            </button>
            <div className="hair flex">
              {(["month", "week"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={cn(
                    "transition-editorial px-3 py-1.5 text-[12px] tracking-[0.12em] uppercase",
                    view === v ? "bg-lime text-background" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
            {view === "month" ? (
              <div className="hair flex">
                <button
                  type="button"
                  onClick={() => shift(-1)}
                  className="text-muted-foreground hover:text-foreground transition-editorial px-3 py-1.5 text-[13px]"
                  aria-label="Previous month"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => shift(1)}
                  className="text-muted-foreground hover:text-foreground transition-editorial border-l border-[var(--border)] px-3 py-1.5 text-[13px]"
                  aria-label="Next month"
                >
                  →
                </button>
              </div>
            ) : null}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="display text-lg font-semibold">
          {view === "month"
            ? monthLabel(cursor.year, cursor.month)
            : `Week of ${shortDate(iso(monday.getFullYear(), monday.getMonth(), monday.getDate()))}`}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {channels.map((c) => (
            <span key={c.id} className="flex items-center gap-1.5">
              <ChannelDot color={c.color} size={6} />
              <span className="label-xs">{c.handle.replace("@", "")}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="hair overflow-hidden">
        <div className="grid grid-cols-7 bg-[var(--surface)]">
          {DAYS.map((d) => (
            <div key={d} className="hair-b px-2 py-2">
              <Label>{d.slice(0, view === "month" ? 3 : 3)}</Label>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px bg-[var(--border)]">
          {cells.map((day, i) => {
            const date = day ? iso(cursor.year, cursor.month, day) : null;
            const items = date ? (byDate.get(date) ?? []) : [];
            return (
              <div
                key={i}
                className={cn(
                  "bg-background transition-editorial p-1.5",
                  view === "month" ? "min-h-[92px]" : "min-h-[240px]",
                  day ? "hover:bg-[var(--surface)]" : "opacity-40",
                )}
              >
                {day ? (
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="num text-[12px] opacity-70">{day}</span>
                    {items.length > 0 ? (
                      <span className="num text-lime text-[11px]">{items.length}</span>
                    ) : null}
                  </div>
                ) : null}
                <div className="flex flex-col gap-1">
                  {items.slice(0, view === "month" ? 3 : 12).map((e) => {
                    const ch = channelById(e.channelId);
                    if (!ch) return null;
                    return (
                      <div
                        key={e.id}
                        title={`${ch.handle} — ${e.title} (${shortDate(e.date)})`}
                        className="truncate px-1.5 py-[3px] text-[10.5px] leading-tight"
                        style={{
                          background: `${ch.color}1a`,
                          borderLeft: `2px solid ${ch.color}`,
                        }}
                      >
                        {view === "month" ? ch.handle.replace("@", "") : e.title}
                      </div>
                    );
                  })}
                  {view === "month" && items.length > 3 ? (
                    <span className="text-muted-foreground px-1.5 text-[10.5px]">
                      +{items.length - 3} more
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <PlanWeekDialog
        open={planOpen}
        onOpenChange={setPlanOpen}
        channels={channels.filter((c) => inScope(c.id))}
      />
    </div>
  );
}
