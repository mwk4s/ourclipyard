import { Label } from "@/components/ui-kit";
import {
  DAY_LABELS,
  HEATMAP_MIN_CLIPS,
  HOUR_BUCKETS,
  postingHeatmap,
} from "@/lib/analytics-derive";
import type { Clip } from "@/lib/db";

/**
 * 7x4 grid of weekday / 6-hour buckets. Strength is a single lime at stepped
 * opacity — never a rainbow scale.
 */
export function PostingHeatmap({ clips }: { clips: Clip[] }) {
  const map = postingHeatmap(clips);

  if (!map.ready) {
    return (
      <div>
        <Label className="mb-2">Best posting time</Label>
        <p className="text-muted-foreground text-[12px]">
          Not enough data — needs {HEATMAP_MIN_CLIPS}+ posted clips ({map.clipCount} so far)
        </p>
      </div>
    );
  }

  const step = (strength: number): number => {
    if (strength <= 0) return 0;
    if (strength < 0.25) return 0.15;
    if (strength < 0.5) return 0.35;
    if (strength < 0.75) return 0.6;
    return 1;
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <Label>Best posting time</Label>
        {map.best ? (
          <span className="text-muted-foreground text-[11px]">
            strongest {DAY_LABELS[map.best.day]} {HOUR_BUCKETS[map.best.bucket]?.label}
          </span>
        ) : null}
      </div>
      <div className="flex gap-1.5">
        <div className="flex flex-col justify-between pt-[15px]">
          {HOUR_BUCKETS.map((bucket) => (
            <span key={bucket.label} className="num text-muted-foreground h-[22px] text-[10px] leading-[22px]">
              {bucket.label}
            </span>
          ))}
        </div>
        <div className="flex-1">
          <div className="mb-1 grid grid-cols-7 gap-1">
            {DAY_LABELS.map((day) => (
              <span key={day} className="text-muted-foreground text-center text-[10px] leading-[14px]">
                {day}
              </span>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            {HOUR_BUCKETS.map((bucket, bucketIndex) => (
              <div key={bucket.label} className="grid grid-cols-7 gap-1">
                {DAY_LABELS.map((day, dayIndex) => {
                  const cell = map.cells.find((c) => c.day === dayIndex && c.bucket === bucketIndex);
                  const opacity = step(cell?.strength ?? 0);
                  return (
                    <div
                      key={`${day}-${bucket.label}`}
                      title={
                        cell && cell.clips > 0
                          ? `${day} ${bucket.label} — ${cell.clips} clip${cell.clips === 1 ? "" : "s"}, ${Math.round(cell.avgViews).toLocaleString()} avg views`
                          : `${day} ${bucket.label} — no clips`
                      }
                      className="hair h-[22px] rounded-[2px]"
                      style={
                        opacity > 0
                          ? { backgroundColor: "var(--lime)", opacity }
                          : { backgroundColor: "var(--raised)" }
                      }
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
