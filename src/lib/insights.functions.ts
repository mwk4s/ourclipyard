import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AnalyzeResult =
  | { ok: true; findings: number; calibrated: number; fresh: boolean }
  | { ok: false; error: string; needsMoreData?: boolean; clipCount?: number };

export type AdaptResult = { ok: true; title: string } | { ok: false; error: string };

const analyzeInput = z.object({
  channelId: z.string().uuid(),
  force: z.boolean().optional(),
});

const adaptInput = z.object({
  fromChannelId: z.string().uuid(),
  toChannelId: z.string().uuid(),
  title: z.string().min(3).max(300),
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

const ADAPT_SCHEMA = {
  type: "OBJECT",
  properties: { title: { type: "STRING" } },
  required: ["title"],
} as const;

/** Rewrites a title that worked on one channel for another channel's audience. */
export const adaptTitleForChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => adaptInput.parse(data))
  .handler(async ({ data, context }): Promise<AdaptResult> => {
    const { supabase } = context;
    // Row-level security only returns channels in the caller's workspace.
    const { data: channels } = await supabase
      .from("channels")
      .select("id, handle, niche, audience, clip_style")
      .in("id", [data.fromChannelId, data.toChannelId]);

    const from = (channels ?? []).find((c) => c.id === data.fromChannelId);
    const to = (channels ?? []).find((c) => c.id === data.toChannelId);
    if (!from || !to) {
      return { ok: false, error: "You do not have access to those channels." };
    }

    const { geminiJson } = await import("@/lib/gemini.server");
    const result = await geminiJson<{ title?: string }>({
      systemPrompt:
        "You adapt a short-form video title that already performed well on one channel so it fits a different channel's audience. Keep the angle that made it work, change the framing and vocabulary to the new audience. Under 70 characters, sentence case, concrete, no emoji, no clickbait punctuation.",
      parts: [
        {
          text: [
            `Original title (performed well on ${from.handle}): ${data.title}`,
            `Original channel niche: ${from.niche || "not specified"} / audience: ${from.audience || "not specified"}`,
            "",
            `Target channel: ${to.handle}`,
            `Target niche: ${to.niche || "not specified"}`,
            `Target audience: ${to.audience || "not specified"}`,
            `Target clip style: ${to.clip_style || "not specified"}`,
          ].join("\n"),
        },
      ],
      responseSchema: ADAPT_SCHEMA,
      temperature: 0.7,
    });

    if (!result.ok) return { ok: false, error: result.error };
    const title = String(result.value.title ?? "").slice(0, 200).trim();
    if (!title) return { ok: false, error: "No adapted title came back. Retry." };
    return { ok: true, title };
  });
