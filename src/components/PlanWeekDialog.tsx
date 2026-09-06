import { useMemo, useState } from "react";
import { Label } from "@/components/ui-kit";
import { useApplySchedule, useWorkspace } from "@/hooks/use-workspace";
import { DAY_LABELS, postingHeatmap } from "@/lib/analytics-derive";
import type { Channel, Topic } from "@/lib/db";
import type { ScheduleAssignment } from "@/lib/db";

interface ChannelPlan {
  channel: Channel;
  assignments: { topic: Topic; date: string; dayIndex: number }[];
  target: number;
  alreadyScheduled: number;
}

function weekDates(): string[] {
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(monday);
    dt.setDate(dt.getDate() + i);
    return dt.toISOString().slice(0, 10);
  });
}

/**
 * Fills each channel's remaining weekly target with its highest-scoring
 * unscheduled topics, preferring the days its analytics say perform best.
 * Nothing is written until Apply.
 */
export function PlanWeekDialog({
  open,
  onOpenChange,
  channels,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  channels: Channel[];
}) {
  const { data: workspace } = useWorkspace();
  const apply = useApplySchedule();
  const [error, setError] = useState<string | null>(null);

  const dates = useMemo(() => weekDates(), []);

  const plans = useMemo<ChannelPlan[]>(() => {
    const first = dates[0]!;
    const last = dates[6]!;
    const todayIso = new Date().toISOString().slice(0, 10);

    return channels.map((channel) => {
      const own = workspace.topics.filter((t) => t.channelId === channel.id);
      const scheduledThisWeek = own.filter(
        (t) => t.column !== "posted" && t.targetDate >= first && t.targetDate <= last,
      );
      const takenDates = new Set(scheduledThisWeek.map((t) => t.targetDate));
      const remaining = Math.max(0, channel.weeklyTarget - scheduledThisWeek.length);

      const heatmap = postingHeatmap(workspace.clips.filter((c) => c.channelId === channel.id));
      const dayStrength = new Map<number, number>();
      for (const cell of heatmap.cells) {
        dayStrength.set(cell.day, (dayStrength.get(cell.day) ?? 0) + cell.strength);
      }

      const openDays = dates
        .map((date, dayIndex) => ({ date, dayIndex }))
        .filter((slot) => slot.date >= todayIso && !takenDates.has(slot.date))
        .sort((a, b) => {
          if (!heatmap.ready) return a.dayIndex - b.dayIndex;
          return (dayStrength.get(b.dayIndex) ?? 0) - (dayStrength.get(a.dayIndex) ?? 0);
        });

      const queue = own
        .filter(
          (t) =>
            t.column !== "posted" &&
            !(t.targetDate >= first && t.targetDate <= last),
        )
        .sort((a, b) => b.hookScore - a.hookScore);

      const assignments = queue.slice(0, Math.min(remaining, openDays.length)).map((topic, i) => {
        const slot = openDays[i]!;
        return { topic, date: slot.date, dayIndex: slot.dayIndex };
      });

      return {
        channel,
        assignments,
        target: channel.weeklyTarget,
        alreadyScheduled: scheduledThisWeek.length,
      };
    });
  }, [channels, workspace.topics, workspace.clips, dates]);

  if (!open) return null;

  const total = plans.reduce((sum, plan) => sum + plan.assignments.length, 0);

  async function applyPlan() {
    setError(null);
    const assignments: ScheduleAssignment[] = plans.flatMap((plan) =>
      plan.assignments.map((a) => ({ topicId: a.topic.id, date: a.date })),
    );
    try {
      await apply.mutateAsync(assignments);
      onOpenChange(false);
    } catch {
      setError("Could not save the plan. Try again.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
      <div role="dialog" aria-label="Plan the week" className="hair bg-surface w-full max-w-[560px]">
        <div className="hair-b flex items-center justify-between px-5 py-4">
          <div>
            <Label>Weekly targets</Label>
            <h2 className="display mt-1.5 text-xl font-semibold">Plan the week</h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-muted-foreground hover:text-foreground transition-editorial text-[12px] tracking-[0.14em] uppercase"
          >
            Close
          </button>
        </div>

        <div className="p-5">
          {total === 0 ? (
            <p className="text-muted-foreground text-[13px]">
              Nothing to add — every channel is at its weekly target, or there are no unscheduled
              topics left in the queue.
            </p>
          ) : (
            <ul>
              {plans.map((plan) => (
                <li key={plan.channel.id} className="hair-b py-2.5">
                  {plan.assignments.length === 0 ? (
                    <span className="text-muted-foreground text-[13px]">
                      No change to {plan.channel.handle} — {plan.alreadyScheduled} of {plan.target}{" "}
                      scheduled
                    </span>
                  ) : (
                    <>
                      <span className="num text-lime text-[13px]">
                        +{plan.assignments.length} to {plan.channel.handle} on{" "}
                        {plan.assignments
                          .map((a) => DAY_LABELS[a.dayIndex])
                          .join(", ")}
                      </span>
                      <ul className="mt-1.5">
                        {plan.assignments.map((a) => (
                          <li key={a.topic.id} className="text-muted-foreground text-[12px] leading-snug">
                            {DAY_LABELS[a.dayIndex]} — {a.topic.title}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {error ? <p className="text-danger mt-3 text-[12px]">{error}</p> : null}
        </div>

        <div className="hair-t flex items-center justify-between gap-3 px-5 py-4">
          <span className="text-muted-foreground text-[12px]">
            Weekly targets are never exceeded. Nothing is saved until you apply.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="hair text-foreground transition-editorial hover:bg-raised px-3.5 py-2 text-[13px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void applyPlan()}
              disabled={total === 0 || apply.isPending}
              className="bg-lime text-background transition-editorial px-3.5 py-2 text-[13px] font-medium hover:opacity-85 disabled:opacity-40"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
