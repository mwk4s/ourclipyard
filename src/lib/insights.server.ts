/**
 * Server-only performance analysis: what distinguishes a channel's best clips
 * from its worst, and how accurate its predicted scores turned out to be.
 * Nothing here invents a finding from thin data — every path has an honest
 * "not enough data" outcome.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { overlapRatio } from "@/lib/text-match";

export const MIN_CLIPS_FOR_INSIGHTS = 10;
export const MIN_SAMPLE_SIZE = 5;
/** Insights are refreshed at most once a week per channel. */
export const INSIGHT_MAX_AGE_MS = 6 * 24 * 60 * 60 * 1000;

export type Confidence = "low" | "medium" | "high";

export interface FindingRow {
  finding: string;
  confidence: Confidence;
  sample_size: number;
}

export type AnalyzeOutcome =
  | { ok: true; findings: number; skipped?: "fresh" }
  | { ok: false; error: string; needsMoreData?: boolean; clipCount?: number };

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          finding: { type: "STRING" },
          confidence: { type: "STRING", enum: ["low", "medium", "high"] },
          sample_size: { type: "INTEGER" },
        },
        required: ["finding", "confidence", "sample_size"],
        propertyOrdering: ["finding", "confidence", "sample_size"],
      },
    },
  },
  required: ["findings"],
} as const;

const SYSTEM_PROMPT = `You are a performance analyst for a YouTube clip channel. You are given two sets of that channel's real posted clips: the top third by views and the bottom third by views, each with view counts, average view percentage, title and publish time.

Report 3 to 5 findings that genuinely distinguish the two sets. Each finding names one concrete difference in title structure, hook type, topic category, clip length or posting time, phrased as a short sentence an editor can act on. Cite the direction of the effect with real numbers where the data supports it.

Rules you must not break:
- Never state a pattern the data does not support. If only one dimension separates the sets, return only that one finding.
- "sample_size" is the number of clips the finding is actually based on. Never overstate it, and never exceed the number of clips provided.
- "confidence" is "high" only when the gap is large and consistent across most of the sample, "medium" when the trend is visible but noisy, "low" otherwise.
- No generic advice ("post consistently", "improve thumbnails") — only what these clips show.`;

interface ClipRecord {
  id: string;
  title: string;
  views: number;
  average_view_percentage: number;
  posted_at: string;
  published_at: string | null;
  topic_id: string | null;
}

function describe(clips: ClipRecord[]): string {
  return clips
    .map((clip) => {
      const when = clip.published_at ?? clip.posted_at;
      const dt = new Date(when);
      const day = Number.isNaN(dt.getTime())
        ? "unknown day"
        : dt.toUTCString().slice(0, 3) + ` ${String(dt.getHours()).padStart(2, "0")}:00`;
      return `- "${clip.title}" — ${clip.views.toLocaleString()} views, ${Math.round(clip.average_view_percentage)}% avg watched, posted ${day}`;
    })
    .join("\n");
}

/** Rebuilds the stored insights for one channel. */
export async function analyzeChannel(
  userId: string,
  channelId: string,
  force = false,
): Promise<AnalyzeOutcome> {
  const { data: channel } = await supabaseAdmin
    .from("channels")
    .select("id, handle, niche, audience, clip_style")
    .eq("id", channelId)
    .maybeSingle();
  const { userCanAccessChannel } = await import("@/lib/access.server");
  if (!channel || !(await userCanAccessChannel(userId, channelId))) {
    return { ok: false, error: "You do not have access to that channel." };
  }

  if (!force) {
    const { data: latest } = await supabaseAdmin
      .from("insights")
      .select("created_at")
      .eq("channel_id", channelId)
      .order("created_at", { ascending: false })
      .limit(1);
    const stamp = latest?.[0]?.created_at;
    if (stamp && Date.now() - new Date(stamp).getTime() < INSIGHT_MAX_AGE_MS) {
      return { ok: true, findings: 0, skipped: "fresh" };
    }
  }

  const { data: clipRows } = await supabaseAdmin
    .from("clips")
    .select("id, title, views, average_view_percentage, posted_at, published_at, topic_id")
    .eq("channel_id", channelId)
    .order("views", { ascending: false });

  const clips = (clipRows ?? []).map((row) => ({
    ...row,
    views: Number(row.views),
    average_view_percentage: Number(row.average_view_percentage),
  })) as ClipRecord[];

  if (clips.length < MIN_CLIPS_FOR_INSIGHTS) {
    return {
      ok: false,
      error: `Not enough data yet — needs ${MIN_CLIPS_FOR_INSIGHTS}+ posted clips`,
      needsMoreData: true,
      clipCount: clips.length,
    };
  }

  const third = Math.max(3, Math.floor(clips.length / 3));
  const top = clips.slice(0, third);
  const bottom = clips.slice(-third);

  const prompt = [
    `Channel: ${channel.handle}`,
    `Niche: ${channel.niche || "not specified"}`,
    `Audience: ${channel.audience || "not specified"}`,
    `Clip style: ${channel.clip_style || "not specified"}`,
    `Clips analysed: ${clips.length} (top ${top.length} vs bottom ${bottom.length})`,
    "",
    `TOP THIRD BY VIEWS:\n${describe(top)}`,
    "",
    `BOTTOM THIRD BY VIEWS:\n${describe(bottom)}`,
    "",
    "What actually separates them?",
  ].join("\n");

  const { geminiJson } = await import("@/lib/gemini.server");
  const result = await geminiJson<{ findings?: FindingRow[] }>({
    systemPrompt: SYSTEM_PROMPT,
    parts: [{ text: prompt }],
    responseSchema: RESPONSE_SCHEMA,
    temperature: 0.3,
  });
  if (!result.ok) return { ok: false, error: result.error };

  const findings = (result.value.findings ?? [])
    .map((row) => ({
      finding: String(row.finding ?? "").slice(0, 400),
      confidence: (["low", "medium", "high"] as const).includes(row.confidence)
        ? row.confidence
        : ("low" as Confidence),
      sample_size: Math.min(clips.length, Math.max(0, Math.round(Number(row.sample_size) || 0))),
    }))
    .filter((row) => row.finding.length > 0 && row.sample_size >= MIN_SAMPLE_SIZE)
    .slice(0, 5);

  if (findings.length === 0) {
    return { ok: false, error: "No pattern was strong enough to report yet." };
  }

  await supabaseAdmin.from("insights").delete().eq("channel_id", channelId);
  const { error } = await supabaseAdmin.from("insights").insert(
    findings.map((row) => ({
      user_id: userId,
      channel_id: channelId,
      finding: row.finding,
      confidence: row.confidence,
      sample_size: row.sample_size,
    })),
  );
  if (error) return { ok: false, error: "Could not store the findings." };

  return { ok: true, findings: findings.length };
}

/**
 * Compares each topic's predicted score against the actual views percentile of
 * its clip, once that clip has been live for a week, and stores the delta.
 */
export async function calibrateChannel(
  userId: string,
  channelId: string,
): Promise<{ scored: number }> {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const { data: clipRows } = await supabaseAdmin
    .from("clips")
    .select("id, title, views, posted_at, topic_id")
    .eq("channel_id", channelId);

  const clips = (clipRows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    views: Number(row.views),
    postedAt: row.posted_at,
    topicId: row.topic_id,
  }));
  if (clips.length < 2) return { scored: 0 };

  const sorted = [...clips].sort((a, b) => a.views - b.views);
  const percentileOf = (views: number): number => {
    const below = sorted.filter((c) => c.views < views).length;
    return Math.round((below / (sorted.length - 1)) * 100);
  };

  const mature = clips.filter((c) => c.postedAt <= weekAgo);
  if (mature.length === 0) return { scored: 0 };

  const { userCanAccessChannel } = await import("@/lib/access.server");
  if (!(await userCanAccessChannel(userId, channelId))) return { scored: 0 };

  const { data: topicRows } = await supabaseAdmin
    .from("topics")
    .select("id, title, score")
    .eq("channel_id", channelId);

  let scored = 0;
  for (const topic of topicRows ?? []) {
    const linked =
      mature.find((c) => c.topicId === topic.id) ??
      mature.find((c) => overlapRatio(c.title, topic.title) >= 0.6);
    if (!linked) continue;
    const error = topic.score - percentileOf(linked.views);
    const { error: updateError } = await supabaseAdmin
      .from("topics")
      .update({ score_error: error })
      .eq("id", topic.id);
    if (!updateError) scored += 1;
  }

  return { scored };
}
