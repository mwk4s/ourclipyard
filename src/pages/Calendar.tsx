import { useEffect, useMemo, useState } from "react";
import { useSearch } from "@tanstack/react-router";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useApplySchedule, useWorkspace } from "@/hooks/use-workspace";
import { ChannelDot, EmptyWorkspace, Label, PageHeader } from "@/components/ui-kit";
import { useScope } from "@/components/channel-scope";
import { monthLabel, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PlanWeekDialog } from "@/components/PlanWeekDialog";
import type { Channel, ScheduledPost } from "@/lib/db";
import type { CalendarSearch } from "@/lib/search-params";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function isoOf(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

interface Cell {
  date: string;
  day: number;
  inMonth: boolean;
}

function monthCells(year: number, month: number): (Cell | null)[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Cell | null)[] = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({ date: isoOf(new Date(year, month, d)), day: d, inMonth: true });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** The current week as real dates, so it works across month boundaries. */
function weekCells(): Cell[] {
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + i);
    return { date: isoOf(dt), day: dt.getDate(), inMonth: true };
  });
}

function EventChip({
  event,
  channel,
  expanded,
  dragging,
}: {
  event: ScheduledPost;
  channel: Channel;
  expanded: boolean;
  dragging?: boolean;
}) {
  return (
    <div
      title={`${channel.handle} — ${event.title} (${shortDate(event.date)}) · drag to reschedule`}
      className={cn(
        "flex items-center gap-1.5 truncate rounded-md px-1.5 py-[3px] text-[11px] leading-tight",
        dragging && "shadow-lg",
      )}
      style={{ background: `${channel.color}24` }}
    >
      <ChannelDot color={channel.color} size={5} />
      <span className="truncate">{expanded ? event.title : channel.handle.replace("@", "")}</span>
    </div>
  );
}

function DraggableEvent(props: { event: ScheduledPost; channel: Channel; expanded: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: props.event.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn("cursor-grab touch-none outline-none", isDragging && "opacity-30")}
    >
      <EventChip {...props} />
    </div>
  );
}

function DayCell({
  dropId,
  cell,
  items,
  view,
  dailyCap,
  isToday,
  channelById,
}: {
  dropId: string;
  cell: Cell | null;
  items: ScheduledPost[];
  view: "month" | "week";
  dailyCap: number;
  isToday: boolean;
  channelById: (id: string) => Channel | undefined;
}) {
  // Blank padding cells get unique ids too; they're disabled as drop targets.
  const { setNodeRef, isOver } = useDroppable({ id: dropId, disabled: !cell });
  const over = dailyCap > 0 && items.length > dailyCap;
  const limit = view === "month" ? 3 : 12;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "bg-background transition-editorial p-1.5",
        view === "month" ? "min-h-[92px]" : "min-h-[240px]",
        cell ? "hover:bg-[var(--surface)]" : "opacity-40",
        isOver && "bg-surface outline outline-1 outline-[var(--lime)]/40",
      )}
    >
      {cell ? (
        <div className="mb-1.5 flex items-baseline justify-between">
          <span className={cn("num text-[12px]", isToday ? "text-lime" : "opacity-70")}>{cell.day}</span>
          {items.length > 0 ? (
            <span
              className={cn("num text-[11px]", over ? "text-danger" : "text-lime")}
              title={over ? `${items.length} planned — your daily pace is ${dailyCap}` : `${items.length} planned`}
            >
              {over ? `${items.length}/${dailyCap}` : items.length}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        {items.slice(0, limit).map((e) => {
          const ch = channelById(e.channelId);
          if (!ch) return null;
          return <DraggableEvent key={e.id} event={e} channel={ch} expanded={view === "week"} />;
        })}
        {items.length > limit ? (
          <span className="text-muted-foreground px-1.5 text-[10.5px]">+{items.length - limit} more</span>
        ) : null}
      </div>
    </div>
  );
}

export function CalendarPage() {
  const { inScope, channelById, channels, loading } = useScope();
  const { data: workspace } = useWorkspace();
  const reschedule = useApplySchedule();
  const search = useSearch({ strict: false }) as CalendarSearch;
  const [view, setView] = useState<"month" | "week">("month");
  const [planOpen, setPlanOpen] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const today = new Date();
  const todayIso = isoOf(today);
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  useEffect(() => {
    if (search.plan) setPlanOpen(true);
  }, [search.plan]);

  const events = useMemo(
    () => workspace.schedule.filter((s) => inScope(s.channelId)),
    [workspace.schedule, inScope],
  );
  const byDate = useMemo(() => {
    const map = new Map<string, ScheduledPost[]>();
    for (const e of events) {
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    }
    return map;
  }, [events]);

  const scoped = channels.filter((c) => inScope(c.id));
  // Combined weekly targets spread over seven days: more than this is overbooked.
  const dailyCap = Math.ceil(scoped.reduce((s, c) => s + c.weeklyTarget, 0) / 7);

  if (!loading && channels.length === 0) {
    return (
      <div>
        <PageHeader title="Calendar" meta="No channels yet" />
        <EmptyWorkspace />
      </div>
    );
  }

  function shift(dir: number) {
    setCursor((c) => {
      const m = c.month + dir;
      if (m < 0) return { year: c.year - 1, month: 11 };
      if (m > 11) return { year: c.year + 1, month: 0 };
      return { year: c.year, month: m };
    });
  }

  function onDragEnd(e: DragEndEvent) {
    setDraggingId(null);
    const date = e.over?.id ? String(e.over.id) : null;
    const event = events.find((x) => x.id === e.active.id);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !event || event.date === date) return;
    reschedule.mutate([{ topicId: event.id, date }]);
  }

  const cells = view === "month" ? monthCells(cursor.year, cursor.month) : weekCells();
  const firstWeekDay = weekCells()[0]!.date;
  const dragging = events.find((e) => e.id === draggingId);
  const draggingChannel = dragging ? channelById(dragging.channelId) : undefined;

  const grid = (
    <div className="grid grid-cols-7 gap-px bg-[var(--border)]">
      {cells.map((cell, i) => (
        <DayCell
          key={cell?.date ?? `blank-${i}`}
          dropId={cell?.date ?? `blank-${i}`}
          cell={cell}
          items={cell ? (byDate.get(cell.date) ?? []) : []}
          view={view}
          dailyCap={dailyCap}
          isToday={cell?.date === todayIso}
          channelById={channelById}
        />
      ))}
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Calendar"
        meta={`${events.length} scheduled posts · drag to reschedule`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlanOpen(true)}
              className="bg-lime text-white rounded-lg transition-editorial px-3.5 py-2 text-[13px] font-medium tracking-tight hover:opacity-85"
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
                    "transition-editorial px-3 py-1.5 text-[12px]",
                    view === v ? "bg-lime text-white rounded-lg" : "text-muted-foreground hover:text-foreground",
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
          {view === "month" ? monthLabel(cursor.year, cursor.month) : `Week of ${shortDate(firstWeekDay)}`}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {channels.map((c) => (
            <span key={c.id} className="flex items-center gap-1.5">
              <ChannelDot color={c.color} size={6} />
              <span className="label-xs">{c.handle.replace("@", "")}</span>
            </span>
          ))}
          {dailyCap > 0 ? (
            <span className="text-muted-foreground text-[11.5px]">Daily pace: {dailyCap}</span>
          ) : null}
        </div>
      </div>

      <div className="hair overflow-hidden">
        <div className="grid grid-cols-7 bg-[var(--surface)]">
          {DAYS.map((d) => (
            <div key={d} className="hair-b px-2 py-2">
              <Label>{d}</Label>
            </div>
          ))}
        </div>
        {/* The authenticated area renders client-side only, so drag & drop is always safe here. */}
        <DndContext
          sensors={sensors}
          onDragStart={(e) => setDraggingId(String(e.active.id))}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDraggingId(null)}
        >
          {grid}
          <DragOverlay dropAnimation={null}>
            {dragging && draggingChannel ? (
              <div className="w-[140px]">
                <EventChip event={dragging} channel={draggingChannel} expanded dragging />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      <PlanWeekDialog
        open={planOpen}
        onOpenChange={setPlanOpen}
        channels={channels.filter((c) => inScope(c.id))}
      />
    </div>
  );
}
