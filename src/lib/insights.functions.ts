import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AnalyzeResult =
  | { ok: true; findings: number; calibrated: number; fresh: boolean }
  | { ok: false; error: string; needsMoreData?: boolean; clipCount?: number };

const analyzeInput = z.object({
  channelId: z.string().uuid(),
  force: z.boolean().optional(),
});

/** Rebuilds one channel's insights and recalibrates its predicted scores. */
export const analyzePerformance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => analyzeInput.parse(data))
  .handler(async ({ data, context }): Promise<AnalyzeResult> => {
    const { analyzeChannel, calibrateChannel } = await import("@/lib/insights.server");
    const outcome = await analyzeChannel(context.userId, data.channelId, data.force ?? false);
    const calibration = await calibrateChannel(context.userId, data.channelId);

    if (!outcome.ok) {
      return {
        ok: false,
        error: outcome.error,
        ...(outcome.needsMoreData ? { needsMoreData: true } : {}),
        ...(outcome.clipCount === undefined ? {} : { clipCount: outcome.clipCount }),
      };
    }
    return {
      ok: true,
      findings: outcome.findings,
      calibrated: calibration.scored,
      fresh: outcome.skipped === "fresh",
    };
  });
